import { describe, expect, it } from "vitest";

import { pluralS, pluralizar } from "./plural";

describe("plural — helpers", () => {
  it("pluralS: 0 usa plural, 1 usa singular, 2+ usa plural", () => {
    expect(pluralS(0, "membro")).toBe("membros");
    expect(pluralS(1, "membro")).toBe("membro");
    expect(pluralS(2, "membro")).toBe("membros");
  });

  it("pluralizar: escolhe a forma certa", () => {
    expect(pluralizar(1, "participante", "participantes")).toBe("participante");
    expect(pluralizar(2, "participante", "participantes")).toBe("participantes");
    expect(pluralizar(0, "participante", "participantes")).toBe("participantes");
  });

  it("frases de contagem não ficam coladas", () => {
    const membros = 1;
    const visitas = 0;
    const total = membros + visitas;
    const frase = `${membros} ${pluralS(membros, "membro")} + ${visitas} ${pluralS(visitas, "visita")} = ${total} total`;
    expect(frase).toBe("1 membro + 0 visitas = 1 total");
  });

  it("membro presente no singular", () => {
    const count = 1;
    expect(`${count} ${pluralizar(count, "membro presente", "membros presentes")}`).toBe("1 membro presente");
  });
});
