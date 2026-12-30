import "server-only";
import { z } from "zod";
import { db } from "./db";
import { serializeDecimals } from "./serialize";

export const publicToursInput = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(24).default(9),
  search: z.string().max(100).optional(),
  destination: z.string().optional(),
  category: z.string().optional(),
  difficulty: z.enum(["EASY", "MODERATE", "CHALLENGING"]).optional(),
  minPrice: z.number().optional(),
  maxPrice: z.number().optional(),
  sort: z.enum(["price_asc", "price_desc", "newest", "popular"]).default("newest"),
  // Web familiar: sólo tours marcados como "Familia".
  family: z.boolean().optional(),
  // Web familiar, "¿Quiénes viajan?": edad del menor del grupo y si viajan adultos mayores.
  youngestAge: z.number().int().min(0).max(17).optional(),
  seniors: z.boolean().optional(),
});

export type PublicToursInput = z.output<typeof publicToursInput>;

/** Catálogo público de tours, con paginación y filtros. */
export async function findPublicTours(input: PublicToursInput) {
  const { page, limit, search, destination, category, difficulty, sort } = input;
  const skip = (page - 1) * limit;

  // Los tours "Familia" sólo se ven en la web familiar; la web general muestra el resto.
  const where: any = { status: "PUBLISHED", isActive: true, isFamily: !!input.family };
  // Sirve si no pide edad mínima o si el menor del grupo la cumple.
  if (input.youngestAge !== undefined) {
    where.AND = [...(where.AND ?? []), { OR: [{ minAge: null }, { minAge: { lte: input.youngestAge } }] }];
  }
  // Con abuelos: sólo tours de dificultad fácil.
  if (input.seniors) where.difficulty = "EASY";

  if (search) {
    const term = search.trim();
    where.OR = [
      { nameEs: { contains: term, mode: "insensitive" } },
      { nameEn: { contains: term, mode: "insensitive" } },
      { shortDescEs: { contains: term, mode: "insensitive" } },
      { shortDescEn: { contains: term, mode: "insensitive" } },
      { destination: { contains: term, mode: "insensitive" } },
      { category: { contains: term, mode: "insensitive" } },
    ];
  }

  if (destination) where.destination = { contains: destination, mode: "insensitive" };
  if (category) where.category = { contains: category, mode: "insensitive" };
  if (difficulty) where.difficulty = difficulty;
  if (input.minPrice !== undefined || input.maxPrice !== undefined) {
    where.pricing = { basePriceUsdAdult: {} };
    if (input.minPrice !== undefined) where.pricing.basePriceUsdAdult.gte = input.minPrice;
    if (input.maxPrice !== undefined) where.pricing.basePriceUsdAdult.lte = input.maxPrice;
  }

  let orderBy: any = { createdAt: "desc" };
  if (sort === "popular") orderBy = { isFeatured: "desc" };

  const [tours, total] = await Promise.all([
    db.tour.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        pricing: {
          select: {
            basePriceUsdAdult: true,
            promoDiscountPercent: true,
            promoStartDate: true,
            promoEndDate: true,
            promoLabelEs: true,
            promoLabelEn: true,
            tiers: {
              where: { isDefault: true },
              take: 1,
              select: { priceUsd: true, isDefault: true, labelEs: true, labelEn: true },
            },
          },
        },
        _count: { select: { departures: true } },
      },
    }),
    db.tour.count({ where }),
  ]);

  return {
    tours: serializeDecimals(tours),
    total,
    pages: Math.ceil(total / limit),
    page,
  };
}
