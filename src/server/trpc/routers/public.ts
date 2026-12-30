import { BUSINESS_CARDS_SETTING_KEY } from "@/lib/business-cards";
import { z } from "zod";
import { router, publicProcedure, rateLimitedProcedure } from "../trpc";
import { RATE_LIMITS } from "@/server/lib/rate-limit";
import { sanitizePlainText } from "@/server/lib/sanitize";
import {
  getCachedFeaturedTours,
  getCachedFamilyFeaturedTours,
  getCachedDestinations,
  getCachedQuoteDestinations,
  getCachedCategories,
  getCachedToursByDestination,
  getCachedFaqs,
  getCachedHomeSections,
  getCachedNavigation,
  getCachedTestimonials,
  getCachedSettings,
  getCachedPublicTours,
  getCachedTourBySlug,
  getCachedActiveBanners,
  getCachedActiveGlobalDiscount,
  getCachedBlogPosts,
  getCachedBlogPost,
} from "@/server/lib/cache";
import { findPublicTours, publicToursInput } from "@/server/lib/public-tours";
import { FAMILY_PREVIEW_TOKEN_KEY, isFamilyFaq } from "@/lib/family-site";
import { getExchangeRates } from "@/server/lib/exchange";
import { linkQuoteRequestClient, syncQuoteRequestToCrm } from "@/server/lib/quote-requests";

export const publicRouter = router({
  // Tours publicados con paginación y filtros
  tours: publicProcedure
    .input(publicToursInput)
    .query(async ({ input }) => {
      // Búsquedas por texto y por precio: casi nunca se repiten, no vale la pena guardarlas en caché.
      const { search, minPrice, maxPrice } = input;
      return search || minPrice !== undefined || maxPrice !== undefined ? findPublicTours(input) : getCachedPublicTours(input);
    }),

  // Tours destacados (para homepage)
  featuredTours: publicProcedure.query(async () => {
    return getCachedFeaturedTours();
  }),

  // Tours destacados de la web familiar (destacados primero, luego los más recientes)
  familyFeaturedTours: publicProcedure.query(async () => {
    return getCachedFamilyFeaturedTours();
  }),

  // Tour por slug
  tourBySlug: publicProcedure
    .input(z.object({ slug: z.string(), family: z.boolean().optional() }))
    .query(async ({ input }) => getCachedTourBySlug(input.slug, !!input.family)),

  // Testimonios aprobados
  testimonials: publicProcedure.query(async () => {
    return getCachedTestimonials();
  }),

  // FAQs publicadas. Las de categoría "familia" son de la web familiar: la web general no las muestra.
  faqs: publicProcedure
    .input(z.object({ scope: z.enum(["general", "all"]).default("general") }).optional())
    .query(async ({ ctx, input }) => {
      const faqs = await getCachedFaqs();
      // Las FAQ familiares sólo se entregan a la web familiar (que además exige acceso para verse).
      const includeFamily = input?.scope === "all" && ctx.site === "FAMILY";
      return includeFamily ? faqs : faqs.filter((f) => !isFamilyFaq(f.category));
    }),

  // Secciones del home
  homeSections: publicProcedure.query(async () => {
    return getCachedHomeSections();
  }),

  // NavItems
  navigation: publicProcedure.query(async () => {
    return getCachedNavigation();
  }),

  // Blog posts publicados
  blogPosts: publicProcedure
    .input(z.object({ page: z.number().int().positive().default(1), limit: z.number().int().positive().max(24).default(6) }))
    .query(async ({ input }) => getCachedBlogPosts(input.page, input.limit)),

  // Blog post individual
  blogPostBySlug: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ input }) => getCachedBlogPost(input.slug)),

  // Settings públicos
  settings: publicProcedure.query(async () => {
    // El token de vista previa de la web familiar es secreto: no sale al navegador. Las tarjetas
    // del equipo (incluidas las desactivadas) tampoco: cada una se ve sólo en su propio enlace.
    const { [FAMILY_PREVIEW_TOKEN_KEY]: _secret, [BUSINESS_CARDS_SETTING_KEY]: _cards, ...settings } = await getCachedSettings();
    return settings;
  }),

  // Tours agrupados por destino (para navbar dinámico)
  toursByDestination: publicProcedure.query(async () => {
    return getCachedToursByDestination();
  }),

  // Destinos únicos (para filtros)
  // Filtros del catálogo: ciudades y categorías de los tours de cada web.
  destinations: publicProcedure.input(z.object({ family: z.boolean().default(false) }).optional()).query(async ({ input }) => {
    return getCachedDestinations(input?.family ?? false);
  }),

  quoteDestinations: publicProcedure.query(async () => getCachedQuoteDestinations()),

  // Categorías únicas (para filtros)
  categories: publicProcedure.input(z.object({ family: z.boolean().default(false) }).optional()).query(async ({ input }) => {
    return getCachedCategories(input?.family ?? false);
  }),

  // Banners promocionales activos (para home page)
  activeBanners: publicProcedure.query(async () => getCachedActiveBanners()),

  // Descuento global activo (Black Friday, etc.)
  activeGlobalDiscount: publicProcedure.query(async () => getCachedActiveGlobalDiscount()),
  // Tipos de cambio USD→X para la MONEDA DE VISUALIZACIÓN.
  // El cobro es siempre en USD: estas tasas no intervienen en ningún importe
  // que se envíe a una pasarela. PEN viene de SUNAT (tipo venta).
  exchangeRates: publicProcedure.query(async () => {
    return getExchangeRates();
  }),

  // Enviar mensaje de contacto (rate limited)
  submitContact: rateLimitedProcedure(RATE_LIMITS.contactForm)
    .input(
      z.object({
        name: z.string().min(1, "Nombre requerido").max(100),
        email: z.string().email("Email inválido"),
        phone: z.string().max(20).optional()
          .refine((val) => !val || /^\+?[\d\s\-().]{6,20}$/.test(val), { message: "Teléfono inválido" }),
        subject: z.string().min(1, "Asunto requerido").max(200),
        message: z.string().min(10, "Mensaje muy corto").max(5000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await ctx.db.contactMessage.create({
        data: {
          name: sanitizePlainText(input.name),
          email: input.email,
          phone: input.phone,
          subject: sanitizePlainText(input.subject),
          message: sanitizePlainText(input.message),
        },
      });
      return { success: true };
    }),

  // Solicitud de cotización: queda en Mensajes del admin y se envía como Lead al CRM
  requestQuote: rateLimitedProcedure(RATE_LIMITS.contactForm)
    .input(
      z.object({
        tourSlug: z.string().max(200).optional(),
        destinations: z.array(z.string().max(60)).max(15).default([]),
        travelWindow: z.enum(["this_month", "1_3_months", "3_6_months", "undecided", "exact"]).optional(),
        name: z.string().trim().min(2, "Nombre requerido").max(100),
        phone: z.string().trim().regex(/^\+?[\d\s\-().]{6,20}$/, "Teléfono inválido").optional().or(z.literal("")),
        email: z.string().trim().email("Email inválido").optional().or(z.literal("")),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
        returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
        adults: z.number().int().min(1).max(50),
        children: z.number().int().min(0).max(50),
        infants: z.number().int().min(0).max(20),
        message: z.string().trim().max(2000).optional(),
        locale: z.enum(["es", "en"]).default("es"),
      })
        .refine((v) => Boolean(v.phone || v.email), {
          message: "Déjanos un WhatsApp o un correo para contactarte",
          path: ["phone"],
        })
        .refine((v) => !v.departureDate || !v.returnDate || v.returnDate >= v.departureDate, {
          message: "La fecha de retorno debe ser posterior a la de salida",
          path: ["returnDate"],
        })
    )
    .mutation(async ({ ctx, input }) => {
      // El tour y su destino se toman de la base, no del navegador
      const tour = input.tourSlug
        ? await ctx.db.tour.findFirst({
            where: { slug: input.tourSlug, status: "PUBLISHED", isActive: true },
            select: { nameEs: true, destination: true },
          })
        : null;
      const destinations = tour
        ? [tour.destination]
        : [...new Set(input.destinations.map((d) => sanitizePlainText(d)).filter(Boolean))];
      const name = sanitizePlainText(input.name);
      const email = input.email ? input.email.toLowerCase() : null;
      const phone = input.phone || null;

      // Primero se guarda en la base propia: aunque el CRM falle, la solicitud no se pierde
      const clientId = await linkQuoteRequestClient(ctx.db, { name, email, phone, locale: input.locale });
      const quoteRequest = await ctx.db.quoteRequest.create({
        data: {
          name,
          email,
          phone,
          locale: input.locale,
          clientId,
          tourSlug: tour ? input.tourSlug : null,
          tourName: tour?.nameEs ?? null,
          destination: destinations.length > 0 ? destinations.join(", ") : null,
          travelWindow: input.travelWindow ?? null,
          departureDate: input.departureDate ? new Date(`${input.departureDate}T00:00:00Z`) : null,
          returnDate: input.returnDate ? new Date(`${input.returnDate}T00:00:00Z`) : null,
          adults: input.adults,
          children: input.children,
          infants: input.infants,
          message: input.message ? sanitizePlainText(input.message) : null,
        },
      });

      await syncQuoteRequestToCrm(ctx.db, quoteRequest);

      return { success: true };
    }),
});
