// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import Busca from "@/pages/Busca";

type QueryRecord = {
  table: string;
  eqs: Array<[string, unknown]>;
  ilike: Array<[string, unknown]>;
  or: string | null;
  limit: number | null;
};

const groupState = vi.hoisted(() => ({
  activeGroupId: "group-1" as string | null,
  loading: false,
}));

const db = vi.hoisted(() => {
  const queries: QueryRecord[] = [];
  const latencyByGroup: Record<string, number> = {};

  const groupIdOf = (record: QueryRecord) =>
    String(record.eqs.find(([column]) => column === "group_id")?.[1] ?? "sem-grupo");

  const rowsFor = (record: QueryRecord) => {
    const groupId = groupIdOf(record);
    if (record.table === "membros") {
      return [
        { id: `membro-${groupId}`, nome: `Ana ${groupId}`, faixa_etaria: "Moças", telefone: null },
      ];
    }
    if (record.table === "reunioes") {
      return [{ id: `reuniao-${groupId}`, data: "2026-01-10", tema: `Tema ${groupId}` }];
    }
    return [
      {
        id: `nota-${groupId}`,
        conteudo: `<p>Nota ${groupId}</p>`,
        created_at: "2026-01-10T10:00:00.000Z",
      },
    ];
  };

  const from = (table: string) => {
    const record: QueryRecord = { table, eqs: [], ilike: [], or: null, limit: null };
    queries.push(record);

    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => {
        record.eqs.push([column, value]);
        return builder;
      },
      or: (expression: string) => {
        record.or = expression;
        return builder;
      },
      ilike: (column: string, value: string) => {
        record.ilike.push([column, value]);
        return builder;
      },
      order: () => builder,
      limit: (value: number) => {
        record.limit = value;
        return builder;
      },
      then: (
        resolve: (value: { data: unknown[]; error: null }) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => {
        const rows = rowsFor(record);
        const latency = latencyByGroup[groupIdOf(record)] ?? 0;
        return new Promise<void>((done) => setTimeout(done, latency))
          .then(() => ({ data: rows, error: null }))
          .then(resolve, reject);
      },
    };

    return builder;
  };

  return { queries, latencyByGroup, from };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: db.from } }));
vi.mock("@/hooks/useActiveGroup", () => ({ useActiveGroup: () => groupState }));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let container: HTMLDivElement;
let root: Root;

const flush = async (ms = 0) => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

const renderBusca = async (query = "ana") => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[`/busca?q=${query}`]}>
        <Busca />
      </MemoryRouter>,
    );
  });
  await flush();
  await flush();
};

const groupFilters = (table: string) =>
  db.queries
    .filter((query) => query.table === table)
    .map((query) => query.eqs.find(([column]) => column === "group_id")?.[1]);

beforeEach(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });

  groupState.activeGroupId = "group-1";
  groupState.loading = false;
  db.queries.length = 0;
  for (const groupId of Object.keys(db.latencyByGroup)) delete db.latencyByGroup[groupId];

  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("Busca — escopo do grupo ativo", () => {
  it("consulta membros, reuniões e notas apenas do grupo ativo", async () => {
    await renderBusca();

    expect(db.queries.map((query) => query.table).sort()).toEqual([
      "membros",
      "notas",
      "reunioes",
    ]);
    expect(groupFilters("membros")).toEqual(["group-1"]);
    expect(groupFilters("reunioes")).toEqual(["group-1"]);
    expect(groupFilters("notas")).toEqual(["group-1"]);

    expect(container.textContent).toContain("Ana group-1");
    expect(container.textContent).toContain("Tema group-1");
    expect(container.textContent).toContain("Nota group-1");
  });

  it("não consulta nenhuma tabela quando não há grupo ativo", async () => {
    groupState.activeGroupId = null;

    await renderBusca();

    expect(db.queries).toHaveLength(0);
    expect(container.textContent).toContain("Selecione ou entre em um grupo para buscar.");
  });

  it("refaz as três consultas com o novo grupo ao trocar de grupo", async () => {
    await renderBusca();
    expect(container.textContent).toContain("Ana group-1");

    groupState.activeGroupId = "group-2";
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/busca?q=ana"]}>
          <Busca />
        </MemoryRouter>,
      );
    });
    await flush();
    await flush();

    expect(groupFilters("membros")).toEqual(["group-1", "group-2"]);
    expect(groupFilters("reunioes")).toEqual(["group-1", "group-2"]);
    expect(groupFilters("notas")).toEqual(["group-1", "group-2"]);
    expect(container.textContent).toContain("Ana group-2");
    expect(container.textContent).not.toContain("Ana group-1");
  });

  it("descarta respostas atrasadas do grupo anterior", async () => {
    db.latencyByGroup["group-1"] = 30;

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/busca?q=ana"]}>
          <Busca />
        </MemoryRouter>,
      );
    });

    // Troca de grupo antes da resposta lenta do grupo anterior chegar.
    groupState.activeGroupId = "group-2";
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/busca?q=ana"]}>
          <Busca />
        </MemoryRouter>,
      );
    });

    await flush(80);

    expect(groupFilters("membros")).toEqual(["group-1", "group-2"]);
    expect(container.textContent).toContain("Ana group-2");
    expect(container.textContent).not.toContain("Ana group-1");
  });
});
