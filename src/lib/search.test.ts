import { describe, expect, it } from "vitest";

import { buildIlikePattern, sanitizeSearchTerm } from "./search";

describe("search helpers", () => {
  it("remove caracteres reservados do PostgREST e curingas do ILIKE", () => {
    expect(sanitizeSearchTerm("Silva, João")).toBe("Silva João");
    expect(sanitizeSearchTerm("50% _desconto*")).toBe("50 desconto");
    expect(sanitizeSearchTerm("nome.(teste)")).toBe("nome teste");
    expect(sanitizeSearchTerm('aspas "duplas"')).toBe("aspas duplas");
  });

  it("normaliza espaços e preserva acentos, hífens e apóstrofos", () => {
    expect(sanitizeSearchTerm("  D'Ávila   Ana-Clara  ")).toBe("D'Ávila Ana-Clara");
  });

  it("monta o padrão ILIKE apenas quando há termo aproveitável", () => {
    expect(buildIlikePattern("reunião")).toBe("%reunião%");
    expect(buildIlikePattern("   ")).toBeNull();
    expect(buildIlikePattern("%_*")).toBeNull();
  });
});
