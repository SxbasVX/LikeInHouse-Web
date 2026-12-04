import { describe, expect, it } from "vitest";
import { draftCreateData } from "../draft";
import { suggestFamilyAges, withFamilyMark } from "../family";
import { candidateJsonSchema } from "../prompt";
import { DOCUMENT_ONLY_FIELDS } from "../enrichment";
import { validateCatalogTour } from "../validator";
import { isBlockingIssue } from "../severity";
import { readyCandidate } from "./fixtures";

const tier = (labelEs: string, ageMin: number | null, ageMax: number | null) =>
  ({ labelEs, labelEn: labelEs, ageMin, ageMax, amount: 50, currency: "USD", priceType: "per_person" as const, source: "document" as const });

describe("importador: web familiar", () => {
  it("sugiere edades a partir de las tarifas por edad del PDF", () => {
    expect(suggestFamilyAges([tier("Adulto", 12, null), tier("Niño", 3, 11)])).toEqual({ minAge: 3, recommendedAgeMin: 3, recommendedAgeMax: 11 });
    expect(suggestFamilyAges([tier("Adulto", 18, null), tier("Niño", 5, 12), tier("Infante", 0, 4)])).toEqual({ minAge: 0, recommendedAgeMin: 0, recommendedAgeMax: 12 });
    expect(suggestFamilyAges([tier("Adulto", null, null)])).toEqual({ minAge: null, recommendedAgeMin: null, recommendedAgeMax: null });
  });

  it("'Crear listos' con Familia marca los no decididos y respeta lo que se decidió en la revisión", () => {
    const plain = readyCandidate();
    expect(withFamilyMark(plain).family).toEqual({ isFamily: true, minAge: null, recommendedAgeMin: null, recommendedAgeMax: null });
    const declined = { ...readyCandidate(), family: { isFamily: false, minAge: null, recommendedAgeMin: null, recommendedAgeMax: null } };
    expect(withFamilyMark(declined).family?.isFamily).toBe(false);
    const reviewed = { ...readyCandidate(), family: { isFamily: true, minAge: 6, recommendedAgeMin: 6, recommendedAgeMax: 12 } };
    expect(withFamilyMark(reviewed).family).toEqual(reviewed.family);
  });

  it("crea el tour como familiar con sus edades sólo si está marcado", () => {
    const data = draftCreateData({ ...readyCandidate(), family: { isFamily: true, minAge: 4, recommendedAgeMin: 6, recommendedAgeMax: 12 } });
    expect(data).toMatchObject({ isFamily: true, minAge: 4, recommendedAgeMin: 6, recommendedAgeMax: 12 });
    expect(draftCreateData(readyCandidate())).not.toHaveProperty("isFamily");
    expect(draftCreateData({ ...readyCandidate(), family: { isFamily: false, minAge: 4, recommendedAgeMin: null, recommendedAgeMax: null } })).not.toHaveProperty("isFamily");
  });

  it("bloquea edades incoherentes de un tour familiar", () => {
    const issues = validateCatalogTour({ ...readyCandidate(), family: { isFamily: true, minAge: 8, recommendedAgeMin: 5, recommendedAgeMax: 12 } });
    expect(issues.some((i) => i.field === "family" && isBlockingIssue(i))).toBe(true);
  });

  it("el modelo nunca decide Familia: no está en su esquema y Claude no puede cambiarlo", () => {
    expect(JSON.parse(candidateJsonSchema()).properties).not.toHaveProperty("family");
    expect(DOCUMENT_ONLY_FIELDS).toContain("family");
  });
});
