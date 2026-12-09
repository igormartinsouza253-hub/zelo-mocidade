import type { Route } from "@playwright/test";

/**
 * Backend Supabase em memória para os testes e2e.
 *
 * O app é o mesmo que roda em produção: só as chamadas HTTP para o Supabase são
 * interceptadas (auth, PostgREST e functions). Isso mantém os testes
 * determinísticos e independentes de credenciais, sem trocar código do app.
 */
export const FAKE_SUPABASE_URL = "http://127.0.0.1:54321";

export const TEST_USER = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  email: "e2e@zelo.test",
  password: "Senha123",
  username: "e2e_user",
};

export const GROUP_A = "11111111-1111-4111-8111-111111111111";
export const GROUP_B = "22222222-2222-4222-8222-222222222222";

export const MEMBER_ANA = "a1111111-1111-4111-8111-111111111111";
export const MEMBER_BRUNO = "a2222222-2222-4222-8222-222222222222";
export const MEMBER_BIA = "b1111111-1111-4111-8111-111111111111";

type Row = Record<string, unknown>;

type GroupSeed = {
  id: string;
  name: string;
  description: string | null;
  role: "admin" | "member";
};

export type FakeSupabase = {
  db: { tables: Record<string, Row[]>; activeGroupId: string };
  handle(route: Route): Promise<void>;
};

const ISO = "2026-01-01T00:00:00.000Z";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS,HEAD",
  "access-control-expose-headers": "content-range",
};

const IGNORED_PARAMS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns", "apikey"]);

function memberRow(id: string, groupId: string, nome: string, faixaEtaria: string): Row {
  return {
    id,
    group_id: groupId,
    nome,
    faixa_etaria: faixaEtaria,
    ativo: true,
    cargos: [],
    telefone: null,
    status_telefone: null,
    observacoes: null,
    data_nascimento: null,
    data_aniversario: null,
    foto_url: null,
    created_by_user_id: TEST_USER.id,
    created_at: ISO,
  };
}

function unquote(value: string): string {
  return value.replace(/^"(.*)"$/s, "$1");
}

function splitTopLevel(value: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const char of value) {
    if (char === "(") depth += 1;
    if (char === ")") depth = Math.max(0, depth - 1);

    if (char === separator && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (current) parts.push(current);
  return parts;
}

function parseList(operand: string): string[] {
  const inner = operand.replace(/^\(/, "").replace(/\)$/, "");
  return splitTopLevel(inner, ",").map((item) => unquote(item.trim()));
}

function like(value: string, pattern: string, caseInsensitive: boolean): boolean {
  const source = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/%/g, ".*")
    .replace(/_/g, ".");
  return new RegExp(`^${source}$`, caseInsensitive ? "i" : "").test(value);
}

function matchesFilter(value: unknown, raw: string): boolean {
  if (raw.startsWith("not.")) return !matchesFilter(value, raw.slice(4));

  const separator = raw.indexOf(".");
  if (separator < 0) return true;

  const operator = raw.slice(0, separator);
  const operand = raw.slice(separator + 1);
  const text = value == null ? "" : String(value);

  switch (operator) {
    case "eq":
      return text === unquote(operand);
    case "neq":
      return text !== unquote(operand);
    case "is":
      return operand === "null" ? value == null : text === unquote(operand);
    case "in":
      return parseList(operand).includes(text);
    case "ilike":
      return like(text, unquote(operand), true);
    case "like":
      return like(text, unquote(operand), false);
    case "gte":
      return text >= unquote(operand);
    case "lte":
      return text <= unquote(operand);
    case "gt":
      return text > unquote(operand);
    case "lt":
      return text < unquote(operand);
    default:
      return true;
  }
}

function matchesOr(row: Row, raw: string): boolean {
  const expression = raw.replace(/^\(/, "").replace(/\)$/, "");

  return splitTopLevel(expression, ",").some((clause) => {
    const separator = clause.indexOf(".");
    if (separator < 0) return false;

    const column = clause.slice(0, separator);
    if (!(column in row)) return false;

    return matchesFilter(row[column], clause.slice(separator + 1));
  });
}

function matches(row: Row, params: URLSearchParams): boolean {
  for (const [key, raw] of params) {
    if (IGNORED_PARAMS.has(key)) continue;

    if (key === "or") {
      if (!matchesOr(row, raw)) return false;
      continue;
    }

    // Filtros de tabelas relacionadas (ex.: reunioes.data) são ignorados.
    if (!(key in row)) continue;
    if (!matchesFilter(row[key], raw)) return false;
  }

  return true;
}

function sortRows(rows: Row[], specs: string[]): Row[] {
  const parsed = specs
    .map((spec) => {
      const [column, direction] = spec.split(".");
      return { column, descending: direction?.startsWith("desc") ?? false };
    })
    .filter((spec) => Boolean(spec.column));

  return [...rows].sort((a, b) => {
    for (const { column, descending } of parsed) {
      const left = a[column];
      const right = b[column];
      if (left === right) continue;

      const result = String(left ?? "") < String(right ?? "") ? -1 : 1;
      return descending ? -result : result;
    }

    return 0;
  });
}

export function createFakeSupabase(): FakeSupabase {
  const groups: GroupSeed[] = [
    { id: GROUP_A, name: "Grupo Alfa", description: "Grupo de teste Alfa", role: "admin" },
    { id: GROUP_B, name: "Grupo Beta", description: "Grupo de teste Beta", role: "member" },
  ];

  const tables: Record<string, Row[]> = {
    profiles: [
      {
        id: TEST_USER.id,
        username: TEST_USER.username,
        email: TEST_USER.email,
        avatar_url: null,
        created_at: ISO,
      },
    ],
    management_groups: groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      photo_url: null,
      created_by: TEST_USER.id,
      created_at: ISO,
    })),
    group_members: [
      {
        id: "c1111111-1111-4111-8111-111111111111",
        group_id: GROUP_A,
        user_id: TEST_USER.id,
        role: "admin",
        created_at: ISO,
      },
      {
        id: "c2222222-2222-4222-8222-222222222222",
        group_id: GROUP_B,
        user_id: TEST_USER.id,
        role: "member",
        created_at: ISO,
      },
    ],
    membros: [
      memberRow(MEMBER_ANA, GROUP_A, "Ana Alfa", "Moças"),
      memberRow(MEMBER_BRUNO, GROUP_A, "Bruno Alfa", "Moços"),
      memberRow(MEMBER_BIA, GROUP_B, "Bia Beta", "Moças"),
    ],
    reunioes: [],
    presencas: [],
    notas: [],
    visitas: [],
    eventos: [],
    cargos: [],
    notifications: [],
    group_join_requests: [],
    group_user_presence: [],
    note_comments: [],
  };

  const db = { tables, activeGroupId: GROUP_A };

  const userPayload = () => ({
    id: TEST_USER.id,
    aud: "authenticated",
    role: "authenticated",
    email: TEST_USER.email,
    email_confirmed_at: ISO,
    phone: "",
    confirmed_at: ISO,
    last_sign_in_at: ISO,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: { username: TEST_USER.username },
    identities: [],
    created_at: ISO,
    updated_at: ISO,
  });

  const sessionPayload = () => ({
    access_token: "e2e-access-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "e2e-refresh-token",
    user: userPayload(),
  });

  const groupRow = (group: GroupSeed) => ({
    group_id: group.id,
    name: group.name,
    description: group.description,
    role: group.role,
    is_active: group.id === db.activeGroupId,
  });

  const jsonBody = (route: Route): Row | Row[] => {
    const raw = route.request().postData();
    if (!raw) return {};
    try {
      return JSON.parse(raw) as Row | Row[];
    } catch {
      return {};
    }
  };

  const fulfill = (route: Route, status: number, body: unknown) =>
    route.fulfill({
      status,
      headers: { ...CORS_HEADERS, "content-type": "application/json; charset=utf-8" },
      body: body === undefined ? "" : JSON.stringify(body),
    });

  const respond = async (
    route: Route,
    rows: Row[],
    options: { status: number; wantsObject: boolean; prefer: string; total: number; isHead: boolean },
  ) => {
    const headers: Record<string, string> = { ...CORS_HEADERS, "content-type": "application/json" };
    if (/count=(exact|planned|estimated)/.test(options.prefer)) {
      headers["content-range"] = rows.length > 0 ? `0-${rows.length - 1}/${options.total}` : `*/${options.total}`;
    }

    if (options.isHead) {
      await route.fulfill({ status: 200, headers, body: "" });
      return;
    }

    if (options.wantsObject) {
      if (rows.length !== 1) {
        await route.fulfill({
          status: 406,
          headers,
          body: JSON.stringify({
            code: "PGRST116",
            details: `Results contain ${rows.length} rows`,
            hint: null,
            message: "JSON object requested, multiple (or no) rows returned",
          }),
        });
        return;
      }

      await route.fulfill({ status: options.status, headers, body: JSON.stringify(rows[0]) });
      return;
    }

    await route.fulfill({ status: options.status, headers, body: JSON.stringify(rows) });
  };

  const handleAuth = async (route: Route, url: URL) => {
    if (url.pathname === "/auth/v1/logout") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS, body: "" });
      return;
    }

    if (url.pathname === "/auth/v1/user") {
      await fulfill(route, 200, userPayload());
      return;
    }

    const credentials = jsonBody(route) as Row;
    const grantType = url.searchParams.get("grant_type");

    if (
      grantType === "password" &&
      (credentials.email !== TEST_USER.email || credentials.password !== TEST_USER.password)
    ) {
      await fulfill(route, 400, {
        code: 400,
        error_code: "invalid_credentials",
        msg: "Invalid login credentials",
        error_description: "Invalid login credentials",
      });
      return;
    }

    await fulfill(route, 200, sessionPayload());
  };

  const handleRpc = async (route: Route, url: URL) => {
    const name = url.pathname.replace("/rest/v1/rpc/", "");
    const args = jsonBody(route) as Row;

    switch (name) {
      case "get_my_group_context":
        await fulfill(route, 200, groups.map(groupRow));
        return;
      case "set_active_group_for_current_user": {
        const target = groups.find((group) => group.id === args._group_id);
        if (target) db.activeGroupId = target.id;
        await fulfill(route, 200, target ? [groupRow(target)] : []);
        return;
      }
      default:
        await fulfill(route, 200, []);
    }
  };

  const handleRest = async (route: Route, url: URL, method: string) => {
    const table = decodeURIComponent(url.pathname.slice("/rest/v1/".length));
    if (!table) {
      await fulfill(route, 200, {});
      return;
    }

    const rows = tables[table] ?? (tables[table] = []);
    const params = url.searchParams;
    const headers = route.request().headers();
    const prefer = headers["prefer"] ?? "";
    const accept = headers["accept"] ?? "";
    const wantsObject = accept.includes("application/vnd.pgrst.object+json");
    const isHead = method === "HEAD";
    const filtered = rows.filter((row) => matches(row, params));

    if (method === "POST") {
      const payload = jsonBody(route);
      const items = Array.isArray(payload) ? payload : [payload];
      const mergeDuplicates = prefer.includes("merge-duplicates");
      const conflictColumns = (params.get("on_conflict") ?? "id")
        .split(",")
        .map((column) => column.trim())
        .filter(Boolean);

      const written = items.map((item) => {
        if (mergeDuplicates) {
          const existing = rows.find((row) =>
            conflictColumns.every((column) => String(row[column]) === String(item[column])),
          );
          if (existing) {
            Object.assign(existing, item);
            return existing;
          }
        }

        const row: Row = {
          id: item.id ?? crypto.randomUUID(),
          created_at: item.created_at ?? new Date().toISOString(),
          ...item,
        };
        rows.push(row);
        return row;
      });

      await respond(route, written, {
        status: 201,
        wantsObject,
        prefer,
        total: written.length,
        isHead,
      });
      return;
    }

    if (method === "PATCH") {
      const patch = jsonBody(route) as Row;
      for (const row of filtered) Object.assign(row, patch);
      await respond(route, filtered, { status: 200, wantsObject, prefer, total: filtered.length, isHead });
      return;
    }

    if (method === "DELETE") {
      const removed = new Set(filtered);
      const kept = rows.filter((row) => !removed.has(row));
      rows.length = 0;
      rows.push(...kept);
      await respond(route, filtered, { status: 200, wantsObject, prefer, total: filtered.length, isHead });
      return;
    }

    let result = filtered;
    const orderSpecs = params.getAll("order").flatMap((value) => value.split(","));
    if (orderSpecs.length > 0) result = sortRows(result, orderSpecs);

    if (params.has("limit")) {
      const limit = Number(params.get("limit"));
      if (Number.isFinite(limit) && limit >= 0) result = result.slice(0, limit);
    }

    if (params.has("offset")) {
      const offset = Number(params.get("offset"));
      if (Number.isFinite(offset) && offset > 0) result = result.slice(offset);
    }

    await respond(route, result, { status: 200, wantsObject, prefer, total: filtered.length, isHead });
  };

  const handle = async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();

    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers: CORS_HEADERS, body: "" });
      return;
    }

    try {
      if (url.pathname.startsWith("/auth/v1/")) {
        await handleAuth(route, url);
        return;
      }

      if (url.pathname.startsWith("/functions/v1/")) {
        await fulfill(route, 200, { ok: true });
        return;
      }

      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        await handleRpc(route, url);
        return;
      }

      if (url.pathname.startsWith("/rest/v1/")) {
        await handleRest(route, url, method);
        return;
      }

      await fulfill(route, 200, {});
    } catch (error) {
      await fulfill(route, 500, {
        code: "E2E_FAKE",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return { db, handle };
}
