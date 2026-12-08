import { describe, expect, it } from "vitest";

import { membroSchema } from "./membroSchema";

const base = {
  nome: "Ana Silva",
  faixa_etaria: "Moças" as const,
  cargos: [],
};

const parse = (overrides: Record<string, unknown>) =>
  membroSchema.safeParse({ ...base, ...overrides });

describe("membroSchema — data de nascimento", () => {
  it("rejeita datas que não existem no calendário", () => {
    expect(parse({ data_nascimento: "2026-02-31" }).success).toBe(false);
    expect(parse({ data_nascimento: "2026-04-31" }).success).toBe(false);
    expect(parse({ data_nascimento: "2025-02-29" }).success).toBe(false);
  });

  it("rejeita anos futuros e idades acima de 120 anos", () => {
    const nextYear = new Date().getFullYear() + 1;
    expect(parse({ data_nascimento: `${nextYear}-01-01` }).success).toBe(false);
    expect(parse({ data_nascimento: "1900-01-01" }).success).toBe(false);
  });

  it("aceita datas reais, incluindo 29 de fevereiro bissexto", () => {
    expect(parse({ data_nascimento: "2000-02-29" }).success).toBe(true);
    expect(parse({ data_nascimento: "1995-12-31" }).success).toBe(true);
  });

  it("aceita o campo vazio ou ausente", () => {
    expect(parse({ data_nascimento: "" }).success).toBe(true);
    expect(parse({}).success).toBe(true);
  });
});

describe("membroSchema — data de aniversário (MM-DD)", () => {
  it("rejeita mês e dia impossíveis", () => {
    expect(parse({ data_aniversario: "99-99" }).success).toBe(false);
    expect(parse({ data_aniversario: "13-01" }).success).toBe(false);
    expect(parse({ data_aniversario: "00-10" }).success).toBe(false);
    expect(parse({ data_aniversario: "02-31" }).success).toBe(false);
    expect(parse({ data_aniversario: "04-31" }).success).toBe(false);
  });

  it("aceita aniversários válidos, inclusive 29 de fevereiro", () => {
    expect(parse({ data_aniversario: "12-31" }).success).toBe(true);
    expect(parse({ data_aniversario: "01-01" }).success).toBe(true);
    expect(parse({ data_aniversario: "02-29" }).success).toBe(true);
  });

  it("aceita o campo vazio ou ausente", () => {
    expect(parse({ data_aniversario: "" }).success).toBe(true);
    expect(parse({}).success).toBe(true);
  });
});
