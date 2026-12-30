import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "./db";
import superjson from "superjson";
import { serializeDecimals } from "./serialize";
import { findPublicTours } from "./public-tours";
import { getTourCategories } from "./tour-categories";
import { getTourDestinations } from "./tour-destinations";
import { splitCategories } from "@/lib/tour-categories";

// ─── Cache Tags ───
export const CACHE_TAGS = {
    tours: "tours",
    content: "content",
    blog: "blog",
    settings: "settings",
    promos: "promos",
    departures: "departures",
    documents: "documents",
} as const;

// ─── Helper ───

// Neon cobra por el tiempo que la base pasa despierta (se duerme tras 5 min sin consultas). Por eso la web
// pública lee de esta caché, y cada cambio hecho en el panel la vacía con revalidateTag. El plazo de un día sólo
// cubre cambios hechos por fuera del panel (consola de Neon, scripts, otro despliegue).
// Quien escriba en una tabla que se lee aquí DEBE llamar a revalidateTag con su etiqueta.
const ONE_DAY = 24 * 60 * 60;

// superjson conserva las fechas: unstable_cache por sí solo las devuelve como texto.
function cachedQuery<A extends unknown[], R>(key: string, tags: string[], query: (...args: A) => Promise<R>) {
    const cached = unstable_cache(
        async (...args: A) => superjson.stringify(serializeDecimals(await query(...args))),
        ["public-v3", key],
        { revalidate: ONE_DAY, tags }
    );
    return async (...args: A): Promise<R> => superjson.parse<R>(await cached(...args));
}

// ─── Cached Queries ───

export const getCachedFeaturedTours = cachedQuery(
    "featured-tours",
    [CACHE_TAGS.tours],
    async () => {
        const tours = await db.tour.findMany({
            // Web general: los tours "Familia" sólo salen en la web familiar.
            where: { status: "PUBLISHED", isActive: true, isFeatured: true, isFamily: false },
            take: 6,
            orderBy: { sortOrder: "asc" },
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
            },
        });
        return tours;
    }
);

// Web familiar: hasta 6 tours "Familia", primero los destacados.
export const getCachedFamilyFeaturedTours = cachedQuery(
    "family-featured-tours",
    [CACHE_TAGS.tours],
    async () => {
        const tours = await db.tour.findMany({
            where: { status: "PUBLISHED", isActive: true, isFamily: true },
            take: 6,
            orderBy: [{ isFeatured: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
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
            },
        });
        return tours;
    }
);

export const getCachedDestinations = cachedQuery(
    "destinations",
    [CACHE_TAGS.tours],
    async (family: boolean) => {
        const tours = await db.tour.findMany({
            where: { status: "PUBLISHED", isActive: true, isFamily: family },
            select: { destination: true },
            distinct: ["destination"],
        });
        return tours.map((t) => t.destination);
    }
);

// Formulario de cotización: la lista oficial de Tours > Ciudades, aunque la ciudad aún no tenga tours publicados
export const getCachedQuoteDestinations = cachedQuery(
    "quote-destinations",
    [CACHE_TAGS.tours],
    async () => getTourDestinations(db)
);

// Filtro público: solo categorías oficiales que tengan algún tour publicado
export const getCachedCategories = cachedQuery(
    "categories",
    [CACHE_TAGS.tours],
    async (family: boolean) => {
        const [official, tours] = await Promise.all([
            getTourCategories(db),
            db.tour.findMany({
                where: { status: "PUBLISHED", isActive: true, isFamily: family },
                select: { category: true },
                distinct: ["category"],
            }),
        ]);
        const used = new Set(tours.flatMap((t) => splitCategories(t.category)));
        return official.filter((c) => used.has(c));
    }
);

export const getCachedToursByDestination = cachedQuery(
    "tours-by-destination",
    [CACHE_TAGS.tours],
    async () => {
        const tours = await db.tour.findMany({
            // Menú de tours de la web general: sin los tours "Familia".
            where: { status: "PUBLISHED", isActive: true, isFamily: false },
            select: {
                slug: true,
                nameEs: true,
                nameEn: true,
                destination: true,
                category: true,
            },
            orderBy: [{ destination: "asc" }, { sortOrder: "asc" }],
        });

        // Group by destination, limit to 5 per destination for navbar mega menu
        const grouped: Record<string, typeof tours> = {};
        for (const tour of tours) {
            if (!grouped[tour.destination]) grouped[tour.destination] = [];
            if (grouped[tour.destination].length < 5) {
                grouped[tour.destination].push(tour);
            }
        }
        return grouped;
    }
);

export const getCachedFaqs = cachedQuery(
    "faqs",
    [CACHE_TAGS.content],
    async () => {
        return db.fAQ.findMany({
            where: { isPublished: true },
            orderBy: { sortOrder: "asc" },
        });
    }
);

export const getCachedHomeSections = cachedQuery(
    "home-sections",
    [CACHE_TAGS.content],
    async () => {
        return db.homeSection.findMany({
            where: { isVisible: true },
            orderBy: { sortOrder: "asc" },
        });
    }
);

export const getCachedNavigation = cachedQuery(
    "navigation",
    [CACHE_TAGS.content],
    async () => {
        return db.navItem.findMany({
            where: { isVisible: true, parentId: null },
            orderBy: { sortOrder: "asc" },
            include: { children: { where: { isVisible: true }, orderBy: { sortOrder: "asc" } } },
        });
    }
);

export const getCachedTestimonials = cachedQuery(
    "testimonials-v2",
    [CACHE_TAGS.content],
    async () => {
        return db.testimonial.findMany({
            where: { isApproved: true },
            orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
            take: 10,
        });
    }
);

export const getCachedSettings = cachedQuery(
    "settings",
    [CACHE_TAGS.settings],
    async () => {
        const settings = await db.setting.findMany();
        return Object.fromEntries(settings.map((s) => [s.key, s.value]));
    }
);

export const getCachedPublicTours = cachedQuery("public-tours", [CACHE_TAGS.tours], findPublicTours);

// Todos los tours publicados, para el sitemap y para saber si un enlace existe sin consultar la base
// (los bots prueban muchas direcciones que no existen).
export const getCachedTourIndex = cachedQuery("tour-index", [CACHE_TAGS.tours], async () =>
    db.tour.findMany({
        where: { status: "PUBLISHED", isActive: true },
        select: { slug: true, updatedAt: true, isFamily: true },
    })
);

const findPublishedTour = cachedQuery("tour-by-slug", [CACHE_TAGS.tours, CACHE_TAGS.departures], async (slug: string) =>
    db.tour.findUnique({
        where: { slug, status: "PUBLISHED", isActive: true },
        include: {
            images: { orderBy: { sortOrder: "asc" }, take: 12 },
            itinerary: { orderBy: { dayNumber: "asc" } },
            pricing: { include: { tiers: { orderBy: { sortOrder: "asc" } } } },
            includes: { orderBy: { sortOrder: "asc" } },
            conditions: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
            // Más de las 12 que se muestran: las que vencen con la ficha en caché se descartan al leer.
            departures: {
                where: { status: "AVAILABLE", departureDate: { gte: new Date() } },
                orderBy: { departureDate: "asc" },
                take: 24,
            },
            seasons: true,
        },
    })
);

/** Ficha de un tour publicado. `family` indica en qué web se pide: cada tour existe sólo en una. */
export async function getCachedTourBySlug(slug: string, family: boolean) {
    const index = await getCachedTourIndex();
    if (!index.some((t) => t.slug === slug && t.isFamily === family)) return null;
    const tour = await findPublishedTour(slug);
    if (!tour || tour.isFamily !== family) return null;
    const now = new Date();
    return { ...tour, departures: tour.departures.filter((d) => d.departureDate >= now).slice(0, 12) };
}

const findActiveBanners = cachedQuery("active-banners", [CACHE_TAGS.promos], async () =>
    db.banner.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } })
);

/** Banners activos en este momento: las fechas se comprueban al leer, no al guardar en caché. */
export async function getCachedActiveBanners() {
    const now = new Date();
    return (await findActiveBanners()).filter((b) => (!b.startsAt || b.startsAt <= now) && (!b.endsAt || b.endsAt >= now));
}

export const getCachedActiveGlobalDiscount = cachedQuery("active-global-discount", [CACHE_TAGS.promos], async () =>
    db.globalDiscount.findFirst({ where: { isActive: true } })
);

// ─── Blog y documentos ───

export const getCachedBlogPosts = cachedQuery("blog-posts", [CACHE_TAGS.blog], async (page: number, limit: number) => {
    const [posts, total] = await Promise.all([
        db.blogPost.findMany({
            where: { isPublished: true },
            orderBy: { publishedAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
            select: {
                id: true, slug: true, titleEs: true, titleEn: true,
                excerptEs: true, excerptEn: true, coverImageUrl: true,
                category: true, publishedAt: true,
            },
        }),
        db.blogPost.count({ where: { isPublished: true } }),
    ]);
    return { posts, total, pages: Math.ceil(total / limit) };
});

export const getCachedBlogIndex = cachedQuery("blog-index", [CACHE_TAGS.blog], async () =>
    db.blogPost.findMany({ where: { isPublished: true }, select: { slug: true, updatedAt: true } })
);

const findBlogPost = cachedQuery("blog-post", [CACHE_TAGS.blog], async (slug: string) =>
    db.blogPost.findUnique({ where: { slug, isPublished: true } })
);

export async function getCachedBlogPost(slug: string) {
    const index = await getCachedBlogIndex();
    return index.some((p) => p.slug === slug) ? findBlogPost(slug) : null;
}

export const getCachedDocument = cachedQuery("document", [CACHE_TAGS.documents], async (slug: string) =>
    db.document.findUnique({ where: { slug, isPublished: true } })
);
