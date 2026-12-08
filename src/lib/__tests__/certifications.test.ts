import { describe, expect, it } from "vitest";
import { allCertifications, nextCertificationSlot, parseCertificationExtras } from "../certifications";

describe("certificados agregados desde el panel", () => {
  it("sin agregados quedan los 6 fijos y el siguiente es el 7", () => {
    expect(allCertifications({})).toHaveLength(6);
    expect(nextCertificationSlot([])).toBe(7);
  });

  it("suma los agregados y descarta datos inválidos, repetidos o que pisan a los fijos", () => {
    const extras = parseCertificationExtras([
      { slot: 7, name: " Travelers' Choice ", description: "Tripadvisor" },
      { slot: 7, name: "Repetido" },
      { slot: 3, name: "Pisa a uno fijo" },
      { slot: 8, name: "" },
      { slot: 9, name: "ISO" },
      "x",
    ]);
    expect(extras).toEqual([
      { slot: 7, name: "Travelers' Choice", description: "Tripadvisor" },
      { slot: 9, name: "ISO", description: "" },
    ]);
    expect(nextCertificationSlot(extras)).toBe(10);
    expect(allCertifications({ certificationExtras: extras }).map((c) => c.slot)).toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
  });

  it("acepta el valor guardado como texto JSON", () => {
    expect(parseCertificationExtras('[{"slot":7,"name":"ISO"}]')).toHaveLength(1);
    expect(parseCertificationExtras("no json")).toEqual([]);
  });
});
