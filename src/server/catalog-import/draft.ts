import type { Prisma } from "@prisma/client";
import type { CatalogTourCandidate } from "./schemas";
import { conditionRows, renderItineraryDay } from "./editorial";
import { validateCatalogTour } from "./validator";
import { publishedPrice } from "./pricing";
import { isBlockingIssue } from "./severity";

export function draftCreateData(candidate: CatalogTourCandidate): Prisma.TourCreateInput {
  // Accepted advisory issues are fine (status READY guarantees they were accepted); blocking ones never are.
  if (validateCatalogTour(candidate).some(isBlockingIssue)) throw new Error("El candidato necesita revisión.");
  return {
    slug: candidate.slug!, status: "DRAFT", isFeatured: false,
    // Many-rate tours are quoted by sales: the lowest rate is shown as "Adquiérelo desde", with no online booking.
    tourType: candidate.informational ? "INFORMATIONAL" : "BOOKABLE",
    // Web familiar: sólo si se marcó en la revisión (o en "Crear listos"); las edades vienen con la marca.
    ...(candidate.family?.isFamily
      ? { isFamily: true, minAge: candidate.family.minAge, recommendedAgeMin: candidate.family.recommendedAgeMin, recommendedAgeMax: candidate.family.recommendedAgeMax }
      : {}),
    category: candidate.category!, destination: candidate.destination!, difficulty: candidate.difficulty!,
    durationDays: candidate.durationDays!, durationNights: candidate.durationNights!, durationHours: candidate.durationHours,
    nameEs: candidate.nameEs!, nameEn: candidate.nameEn!,
    shortDescEs: candidate.shortDescEs!, shortDescEn: candidate.shortDescEn!,
    longDescEs: candidate.longDescEs!, longDescEn: candidate.longDescEn!,
    metaTitleEs: candidate.metaTitleEs, metaTitleEn: candidate.metaTitleEn, metaDescEs: candidate.metaDescEs, metaDescEn: candidate.metaDescEn,
    itinerary: { create: candidate.itinerary.map((day) => ({
      // A missing day title is an accepted warning, not a reason to fail: fall back to "Día N".
      dayNumber: day.dayNumber, titleEs: day.titleEs ?? `Día ${day.dayNumber}`, titleEn: day.titleEn ?? `Day ${day.dayNumber}`,
      descriptionEs: renderItineraryDay(day, "Es"), descriptionEn: renderItineraryDay(day, "En"),
    })) },
    // Tiers are the source of price truth. Leave legacy defaults to the existing schema.
    // Published USD: converted at the stored SUNAT rate, plus the markup (validation guarantees both exist).
    pricing: { create: { tiers: { create: candidate.prices.map((price, sortOrder) => ({
      labelEs: price.labelEs!, labelEn: price.labelEn!, ageMin: price.ageMin, ageMax: price.ageMax,
      priceUsd: publishedPrice(price, candidate.priceAdjustment)!.final, isDefault: sortOrder === 0, sortOrder,
    })) } } },
    includes: { create: [
      ...candidate.includesEs.map((textEs, sortOrder) => ({ type: "INCLUDE", textEs, textEn: candidate.includesEn[sortOrder], sortOrder })),
      ...candidate.excludesEs.map((textEs, sortOrder) => ({ type: "EXCLUDE", textEs, textEn: candidate.excludesEn[sortOrder], sortOrder })),
    ] },
    conditions: { create: conditionRows(candidate) },
  };
}
