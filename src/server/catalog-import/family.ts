// Web familiar en el importador: la marca "Familia" y las edades las pone una persona (o "Crear listos"),
// nunca el modelo. Las edades se sugieren de las tarifas de menores del PDF (Niño 3-11, Infante 0-2…), editables.
import type { CatalogFamily, CatalogTourCandidate } from "./schemas";

const CHILD_MAX_AGE = 17;
const clampAge = (n: number) => Math.min(99, Math.max(0, Math.round(n)));

/**
 * Sólo cuentan las tarifas de menores (con edad tope ≤ 17): una tarifa de adulto o de jubilado (65+) no dice
 * desde qué edad pueden ir los niños. Sin tarifas de menores con edades, no se sugiere nada.
 */
export function suggestFamilyAges(prices: CatalogTourCandidate["prices"]): Omit<CatalogFamily, "isFamily"> {
  const minors = prices.filter((p) => p.ageMax !== null && p.ageMax <= CHILD_MAX_AGE);
  if (!minors.length) return { minAge: null, recommendedAgeMin: null, recommendedAgeMax: null };
  // Una tarifa de menores sin edad mínima no dice "desde 0": queda como desconocida.
  const knownMins = minors.flatMap((p) => (p.ageMin === null ? [] : [p.ageMin]));
  const minAge = knownMins.length ? clampAge(Math.min(...knownMins)) : null;
  return { minAge, recommendedAgeMin: minAge, recommendedAgeMax: clampAge(Math.max(...minors.map((p) => p.ageMax!))) };
}

/** "Crear listos" con "Marcar como Familia": respeta lo decidido en la revisión y sugiere edades si no las hay. */
export function withFamilyMark(candidate: CatalogTourCandidate): CatalogTourCandidate {
  // Si en la revisión ya se marcó (o se desmarcó) Familia, esa decisión manda.
  if (candidate.family) return candidate;
  return { ...candidate, family: { isFamily: true, ...suggestFamilyAges(candidate.prices) } };
}
