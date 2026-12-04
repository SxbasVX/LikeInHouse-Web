// Web familiar en el importador: la marca "Familia" y las edades las pone una persona (o "Crear listos"),
// nunca el modelo. Las edades se sugieren de las tarifas del PDF (Niño 3-11, Infante 0-2…), editables.
import type { CatalogFamily, CatalogTourCandidate } from "./schemas";

const CHILD_MAX_AGE = 17;

/** Edad mínima = la menor edad con tarifa; rango recomendado = el de las tarifas de menores. Null si el PDF no trae edades. */
export function suggestFamilyAges(prices: CatalogTourCandidate["prices"]): Omit<CatalogFamily, "isFamily"> {
  const withAge = prices.filter((p) => p.ageMin !== null || p.ageMax !== null);
  const mins = withAge.map((p) => p.ageMin ?? 0);
  const minAge = mins.length ? Math.min(...mins) : null;
  const minors = withAge.filter((p) => p.ageMax !== null && p.ageMax <= CHILD_MAX_AGE);
  if (!minors.length) return { minAge, recommendedAgeMin: null, recommendedAgeMax: null };
  const from = Math.min(...minors.map((p) => p.ageMin ?? 0));
  const to = Math.max(...minors.map((p) => p.ageMax!));
  return { minAge, recommendedAgeMin: Math.max(from, minAge ?? 0), recommendedAgeMax: to };
}

/** "Crear listos" con "Marcar como Familia": respeta lo decidido en la revisión y sugiere edades si no las hay. */
export function withFamilyMark(candidate: CatalogTourCandidate): CatalogTourCandidate {
  // Si en la revisión ya se marcó (o se desmarcó) Familia, esa decisión manda.
  if (candidate.family) return candidate;
  return { ...candidate, family: { isFamily: true, ...suggestFamilyAges(candidate.prices) } };
}
