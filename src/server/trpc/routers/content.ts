import type { PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { revalidateTag } from "next/cache";
import { router, protectedProcedure, roleProtectedProcedure } from "../trpc";
import { sanitizeHtml } from "@/server/lib/sanitize";
import { CACHE_TAGS } from "@/server/lib/cache";
import { randomBytes } from "node:crypto";
import {
  FAMILY_CAPTION_MAX,
  FAMILY_GALLERY_MAX,
  FAMILY_IMAGES_SETTING_KEY,
  FAMILY_PREVIEW_TOKEN_KEY,
  FAMILY_SITE_SETTING_KEY,
  FAMILY_INVITE_SETTING_KEY,
  isFamilyInviteEnabled,
  getFamilyBaseUrl,
  parseFamilySiteImages,
  parseFamilySiteSetting,
} from "@/lib/family-site";
import {
  BUSINESS_CARD_ROUTE,
  BUSINESS_CARDS_SETTING_KEY,
  businessCardsSchema,
  canManageBusinessCards,
  parseBusinessCards,
} from "@/lib/business-cards";
import { getBaseUrl } from "@/lib/seo";

const familyPhotoUrl = z.string().url().startsWith("https://").max(1000);

const familyPreviewUrl = (token: string) =>
  `${getFamilyBaseUrl()}/api/familia/preview?token=${encodeURIComponent(token)}`;

const adminOrMarketing = roleProtectedProcedure(["ADMIN", "MARKETING"]);
const adminOrSales = roleProtectedProcedure(["ADMIN", "SALES"]);

// El correo se lee de la base (no de la sesión) para que un cambio de cuenta aplique al instante.
async function userCanManageCards(ctx: { db: PrismaClient; user: { id: string } }) {
  const row = await ctx.db.user.findUnique({ where: { id: ctx.user.id }, select: { email: true } });
  return canManageBusinessCards(row?.email);
}

const businessCardsManager = protectedProcedure.use(async ({ ctx, next }) => {
  if (!(await userCanManageCards(ctx))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Sólo la cuenta de desarrollo puede modificar las tarjetas" });
  }
  return next({ ctx });
});

export const contentRouter = router({
  // ===== FAQs =====
  faqList: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.fAQ.findMany({
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }],
    });
  }),

  faqCreate: adminOrMarketing
    .input(z.object({
      questionEs: z.string().min(1),
      questionEn: z.string().min(1),
      answerEs: z.string().min(1),
      answerEn: z.string().min(1),
      category: z.string().optional(),
      sortOrder: z.number().default(0),
      isPublished: z.boolean().default(true),
    }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.fAQ.create({
        data: {
          ...input,
          answerEs: sanitizeHtml(input.answerEs),
          answerEn: sanitizeHtml(input.answerEn),
        },
      });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  faqUpdate: adminOrMarketing
    .input(z.object({
      id: z.string(),
      questionEs: z.string().min(1).optional(),
      questionEn: z.string().min(1).optional(),
      answerEs: z.string().min(1).optional(),
      answerEn: z.string().min(1).optional(),
      category: z.string().optional(),
      sortOrder: z.number().optional(),
      isPublished: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      if (data.answerEs) data.answerEs = sanitizeHtml(data.answerEs);
      if (data.answerEn) data.answerEn = sanitizeHtml(data.answerEn);
      const result = await ctx.db.fAQ.update({ where: { id }, data });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  faqDelete: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.fAQ.delete({ where: { id: input.id } });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  // ===== Testimonios =====
  testimonialList: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.testimonial.findMany({
      orderBy: { createdAt: "desc" },
    });
  }),

  testimonialUpdate: adminOrMarketing
    .input(z.object({
      id: z.string(),
      isApproved: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const result = await ctx.db.testimonial.update({ where: { id }, data });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  testimonialDelete: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.testimonial.delete({ where: { id: input.id } });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  // ===== Blog Posts =====
  blogList: protectedProcedure
    .input(z.object({
      page: z.number().min(1).default(1),
      limit: z.number().min(1).max(50).default(10),
    }))
    .query(async ({ ctx, input }) => {
      const { page, limit } = input;
      const skip = (page - 1) * limit;

      const [posts, total] = await Promise.all([
        ctx.db.blogPost.findMany({
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            slug: true,
            titleEs: true,
            titleEn: true,
            excerptEs: true,
            category: true,
            isPublished: true,
            publishedAt: true,
            coverImageUrl: true,
            createdAt: true,
          },
        }),
        ctx.db.blogPost.count(),
      ]);

      return { posts, total, pages: Math.ceil(total / limit), page };
    }),

  blogGetById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const post = await ctx.db.blogPost.findUnique({ where: { id: input.id } });
      if (!post) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Post no encontrado" });
      }
      return post;
    }),

  blogTogglePublish: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const post = await ctx.db.blogPost.findUnique({ where: { id: input.id } });
      if (!post) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Post no encontrado" });
      }

      const result = await ctx.db.blogPost.update({
        where: { id: input.id },
        data: {
          isPublished: !post.isPublished,
          publishedAt: !post.isPublished ? new Date() : null,
        },
      });
      revalidateTag(CACHE_TAGS.blog);
      return result;
    }),

  blogCreate: adminOrMarketing
    .input(z.object({
      slug: z.string().min(3).regex(/^[a-z0-9-]+$/),
      titleEs: z.string().min(1),
      titleEn: z.string().min(1),
      excerptEs: z.string().min(1),
      excerptEn: z.string().min(1),
      contentEs: z.string().min(1),
      contentEn: z.string().min(1),
      coverImageUrl: z.string().optional(),
      category: z.string().optional(),
      isPublished: z.boolean().default(false),
      metaTitleEs: z.string().optional(),
      metaDescEs: z.string().optional(),
      metaTitleEn: z.string().optional(),
      metaDescEn: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      // Use transaction to prevent slug race condition
      const result = await ctx.db.$transaction(async (tx) => {
        const existing = await tx.blogPost.findUnique({ where: { slug: input.slug } });
        if (existing) {
          throw new TRPCError({ code: "CONFLICT", message: "Ya existe un post con ese slug" });
        }

        return tx.blogPost.create({
          data: {
            ...input,
            contentEs: sanitizeHtml(input.contentEs),
            contentEn: sanitizeHtml(input.contentEn),
            publishedAt: input.isPublished ? new Date() : null,
          },
        });
      });
      revalidateTag(CACHE_TAGS.blog);
      return result;
    }),

  blogUpdate: adminOrMarketing
    .input(z.object({
      id: z.string(),
      slug: z.string().min(3).regex(/^[a-z0-9-]+$/).optional(),
      titleEs: z.string().min(1).optional(),
      titleEn: z.string().min(1).optional(),
      excerptEs: z.string().min(1).optional(),
      excerptEn: z.string().min(1).optional(),
      contentEs: z.string().optional(),
      contentEn: z.string().optional(),
      coverImageUrl: z.string().optional(),
      category: z.string().optional(),
      metaTitleEs: z.string().optional(),
      metaDescEs: z.string().optional(),
      metaTitleEn: z.string().optional(),
      metaDescEn: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      if (data.contentEs) data.contentEs = sanitizeHtml(data.contentEs);
      if (data.contentEn) data.contentEn = sanitizeHtml(data.contentEn);

      // Wrap in transaction to prevent TOCTOU slug race condition
      const result = await ctx.db.$transaction(async (tx) => {
        const post = await tx.blogPost.findUnique({ where: { id } });
        if (!post) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Post no encontrado" });
        }

        if (data.slug && data.slug !== post.slug) {
          const slugExists = await tx.blogPost.findUnique({ where: { slug: data.slug } });
          if (slugExists) {
            throw new TRPCError({ code: "CONFLICT", message: "Ya existe un post con ese slug" });
          }
        }

        return tx.blogPost.update({ where: { id }, data });
      });

      revalidateTag(CACHE_TAGS.blog);
      return result;
    }),

  blogDelete: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.blogPost.delete({ where: { id: input.id } });
      revalidateTag(CACHE_TAGS.blog);
      return result;
    }),

  // ===== Home Sections =====
  homeSectionList: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.homeSection.findMany({
      orderBy: { sortOrder: "asc" },
    });
  }),

  homeSectionToggleVisible: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const section = await ctx.db.homeSection.findUnique({ where: { id: input.id } });
      if (!section) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Sección no encontrada" });
      }

      const result = await ctx.db.homeSection.update({
        where: { id: input.id },
        data: { isVisible: !section.isVisible },
      });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  homeSectionUpdate: adminOrMarketing
    .input(z.object({
      id: z.string(),
      titleEs: z.string().optional(),
      titleEn: z.string().optional(),
      subtitleEs: z.string().optional(),
      subtitleEn: z.string().optional(),
      imageUrl: z.string().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.homeSection.update({
        where: { id: input.id },
        data: {
          titleEs: input.titleEs,
          titleEn: input.titleEn,
          subtitleEs: input.subtitleEs,
          subtitleEn: input.subtitleEn,
          imageUrl: input.imageUrl,
        },
      });
      revalidateTag(CACHE_TAGS.content);
      return result;
    }),

  // ===== Settings =====
  settingsList: protectedProcedure.query(async ({ ctx }) => {
    // La web familiar se maneja con su propia tarjeta; su token de vista previa no se lista aquí.
    return ctx.db.setting.findMany({
      where: { key: { notIn: [FAMILY_SITE_SETTING_KEY, FAMILY_PREVIEW_TOKEN_KEY, FAMILY_IMAGES_SETTING_KEY, FAMILY_INVITE_SETTING_KEY, BUSINESS_CARDS_SETTING_KEY] } },
      orderBy: { key: "asc" },
    });
  }),

  // ===== Tarjetas de presentación digitales =====
  // DEVELOPER: la cuenta de desarrollo las administra desde /admin/dev/tarjetas.
  businessCardsList: roleProtectedProcedure(["ADMIN", "MARKETING", "DEVELOPER"]).query(async ({ ctx }) => {
    const row = await ctx.db.setting.findUnique({ where: { key: BUSINESS_CARDS_SETTING_KEY } });
    return {
      cards: parseBusinessCards(row?.value),
      baseUrl: `${getBaseUrl()}${BUSINESS_CARD_ROUTE}`,
      canEdit: await userCanManageCards(ctx),
    };
  }),

  // Guarda la lista completa (crear, editar, ordenar, activar y borrar pasan por aquí).
  businessCardsSave: businessCardsManager
    .input(z.object({ cards: businessCardsSchema }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.setting.upsert({
        where: { key: BUSINESS_CARDS_SETTING_KEY },
        create: { key: BUSINESS_CARDS_SETTING_KEY, value: input.cards },
        update: { value: input.cards },
      });
      revalidateTag(CACHE_TAGS.settings);
      return { cards: input.cards };
    }),

  // ===== Web familiar (borrador hasta que se apruebe) =====
  familySiteStatus: roleProtectedProcedure(["ADMIN", "MARKETING"]).query(async ({ ctx }) => {
    const rows = await ctx.db.setting.findMany({
      where: { key: { in: [FAMILY_SITE_SETTING_KEY, FAMILY_PREVIEW_TOKEN_KEY, FAMILY_IMAGES_SETTING_KEY, FAMILY_INVITE_SETTING_KEY] } },
    });
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    const { published, previewToken } = parseFamilySiteSetting(map);
    const familyTours = await ctx.db.tour.count({ where: { isFamily: true, isActive: true, status: "PUBLISHED" } });
    return {
      published,
      siteUrl: `${getFamilyBaseUrl()}/es`,
      previewUrl: previewToken ? familyPreviewUrl(previewToken) : null,
      familyTours,
      images: parseFamilySiteImages(map),
      inviteEnabled: isFamilyInviteEnabled(map),
    };
  }),

  // Crea (o renueva, invalidando el anterior) el enlace de vista previa.
  familySitePreviewLink: roleProtectedProcedure(["ADMIN", "MARKETING"])
    .input(z.object({ regenerate: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const current = await ctx.db.setting.findUnique({ where: { key: FAMILY_PREVIEW_TOKEN_KEY } });
      let token = parseFamilySiteSetting({ [FAMILY_PREVIEW_TOKEN_KEY]: current?.value }).previewToken;
      if (!token || input.regenerate) {
        token = randomBytes(24).toString("base64url");
        await ctx.db.setting.upsert({
          where: { key: FAMILY_PREVIEW_TOKEN_KEY },
          create: { key: FAMILY_PREVIEW_TOKEN_KEY, value: token },
          update: { value: token },
        });
        revalidateTag(CACHE_TAGS.settings);
      }
      return { previewUrl: familyPreviewUrl(token) };
    }),

  // Fotos de la web familiar: la del inicio y las de "Momentos en familia".
  familySiteImagesUpdate: roleProtectedProcedure(["ADMIN", "MARKETING"])
    .input(z.object({
      hero: z.string().url().startsWith("https://").max(1000).nullable(),
      gallery: z
        .array(z.object({
          url: z.string().url().startsWith("https://").max(1000),
          caption: z.string().trim().max(FAMILY_CAPTION_MAX).default(""),
        }))
        .max(FAMILY_GALLERY_MAX),
      generations: z
        .object({
          kids: familyPhotoUrl.nullable(),
          teens: familyPhotoUrl.nullable(),
          parents: familyPhotoUrl.nullable(),
          grandparents: familyPhotoUrl.nullable(),
        })
        .default({ kids: null, teens: null, parents: null, grandparents: null }),
    }))
    .mutation(async ({ ctx, input }) => {
      const value = { hero: input.hero, gallery: input.gallery, generations: input.generations };
      await ctx.db.setting.upsert({
        where: { key: FAMILY_IMAGES_SETTING_KEY },
        create: { key: FAMILY_IMAGES_SETTING_KEY, value },
        update: { value },
      });
      revalidateTag(CACHE_TAGS.settings);
      return value;
    }),

  // Encender o apagar el aviso "¿Viajas en familia?" de la web general.
  familyInviteSet: roleProtectedProcedure(["ADMIN", "MARKETING"])
    .input(z.object({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const value = { enabled: input.enabled, updatedAt: new Date().toISOString() };
      await ctx.db.setting.upsert({
        where: { key: FAMILY_INVITE_SETTING_KEY },
        create: { key: FAMILY_INVITE_SETTING_KEY, value },
        update: { value },
      });
      revalidateTag(CACHE_TAGS.settings);
      return { enabled: input.enabled };
    }),

  // Aprobar (publicar) o volver a borrador la web familiar. Sólo administradores.
  familySitePublish: roleProtectedProcedure(["ADMIN"])
    .input(z.object({ published: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const value = { published: input.published, updatedAt: new Date().toISOString() };
      await ctx.db.setting.upsert({
        where: { key: FAMILY_SITE_SETTING_KEY },
        create: { key: FAMILY_SITE_SETTING_KEY, value },
        update: { value },
      });
      revalidateTag(CACHE_TAGS.settings);
      return { published: input.published };
    }),

  settingUpsert: roleProtectedProcedure(["ADMIN"])
    .input(z.object({
      key: z.string().min(1).max(100).regex(/^[a-zA-Z0-9_.:-]+$/, "Clave inválida")
        .refine((k) => ![FAMILY_SITE_SETTING_KEY, FAMILY_PREVIEW_TOKEN_KEY, FAMILY_IMAGES_SETTING_KEY, FAMILY_INVITE_SETTING_KEY].includes(k), "Esta clave se maneja desde la tarjeta Web familiar")
        .refine((k) => k !== BUSINESS_CARDS_SETTING_KEY, "Esta clave se maneja desde Contenido > Tarjetas"),
      value: z.unknown().refine(
        (val) => {
          try { return JSON.stringify(val).length <= 10000; } catch { return false; }
        },
        { message: "El valor es demasiado grande (máximo 10KB)" }
      ),
    }))
    .mutation(async ({ ctx, input }) => {
      const jsonValue = input.value as any;
      const result = await ctx.db.setting.upsert({
        where: { key: input.key },
        create: { key: input.key, value: jsonValue },
        update: { value: jsonValue },
      });
      revalidateTag(CACHE_TAGS.settings);
      return result;
    }),

  exchangeSettingsUpdate: roleProtectedProcedure(["ADMIN"])
    .input(z.object({
      enabled: z.boolean(),
      mode: z.enum(["SUNAT", "MANUAL"]),
      manualRate: z.number().positive().max(100).optional(),
    }).superRefine((input, ctx) => {
      if (input.mode === "MANUAL" && input.manualRate === undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["manualRate"], message: "Ingresa un tipo de cambio manual válido" });
      }
    }))
    .mutation(async ({ ctx, input }) => {
      const values = [
        { key: "currencyDisplayEnabled", value: input.enabled },
        { key: "penExchangeRateMode", value: input.mode },
        { key: "penExchangeRate", value: input.manualRate ?? 0 },
      ];
      await ctx.db.$transaction(
        values.map(({ key, value }) =>
          ctx.db.setting.upsert({
            where: { key },
            create: { key, value },
            update: { value },
          })
        )
      );
      revalidateTag(CACHE_TAGS.settings);
      return { success: true };
    }),

  // ===== Mensajes de Contacto =====
  contactList: adminOrSales
    .input(z.object({
      page: z.number().min(1).default(1),
      limit: z.number().min(1).max(50).default(10),
      isRead: z.boolean().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const { page, limit, isRead } = input;
      const skip = (page - 1) * limit;

      const where = isRead !== undefined ? { isRead } : {};

      const [messages, total] = await Promise.all([
        ctx.db.contactMessage.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: "desc" },
        }),
        ctx.db.contactMessage.count({ where }),
      ]);

      return { messages, total, pages: Math.ceil(total / limit), page };
    }),

  contactMarkRead: adminOrSales
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.contactMessage.update({
        where: { id: input.id },
        data: { isRead: true },
      });
    }),

  contactDelete: roleProtectedProcedure(["ADMIN"])
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.contactMessage.delete({ where: { id: input.id } });
    }),

  // ===== BANNERS PROMOCIONALES =====
  bannerList: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.banner.findMany({ orderBy: { sortOrder: "asc" } });
  }),

  bannerCreate: adminOrMarketing
    .input(z.object({
      titleEs: z.string().min(1),
      titleEn: z.string().min(1),
      subtitleEs: z.string().optional(),
      subtitleEn: z.string().optional(),
      imageUrl: z.string().url(),
      linkUrl: z.string().url().optional().or(z.literal("")),
      linkTextEs: z.string().optional(),
      linkTextEn: z.string().optional(),
      isActive: z.boolean().default(true),
      startsAt: z.string().optional(),
      endsAt: z.string().optional(),
      sortOrder: z.number().default(0),
    }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.banner.create({
        data: {
          ...input,
          linkUrl: input.linkUrl || null,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          endsAt: input.endsAt ? new Date(input.endsAt) : null,
        },
      });
      revalidateTag(CACHE_TAGS.promos);
      return result;
    }),

  bannerUpdate: adminOrMarketing
    .input(z.object({
      id: z.string(),
      titleEs: z.string().min(1).optional(),
      titleEn: z.string().min(1).optional(),
      subtitleEs: z.string().optional(),
      subtitleEn: z.string().optional(),
      imageUrl: z.string().url().optional(),
      linkUrl: z.string().url().optional().or(z.literal("")),
      linkTextEs: z.string().optional(),
      linkTextEn: z.string().optional(),
      isActive: z.boolean().optional(),
      startsAt: z.string().optional().nullable(),
      endsAt: z.string().optional().nullable(),
      sortOrder: z.number().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      const result = await ctx.db.banner.update({
        where: { id },
        data: {
          ...data,
          linkUrl: data.linkUrl || null,
          startsAt: data.startsAt ? new Date(data.startsAt) : data.startsAt === null ? null : undefined,
          endsAt: data.endsAt ? new Date(data.endsAt) : data.endsAt === null ? null : undefined,
        },
      });
      revalidateTag(CACHE_TAGS.promos);
      return result;
    }),

  bannerDelete: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.banner.delete({ where: { id: input.id } });
      revalidateTag(CACHE_TAGS.promos);
      return result;
    }),

  // ===== DESCUENTO GLOBAL =====
  globalDiscountList: protectedProcedure.query(async ({ ctx }) => {
    return ctx.db.globalDiscount.findMany({ orderBy: { createdAt: "desc" } });
  }),

  globalDiscountCreate: adminOrMarketing
    .input(z.object({
      name: z.string().min(1),
      percent: z.number().min(1).max(99),
    }))
    .mutation(async ({ ctx, input }) => {
      return ctx.db.globalDiscount.create({
        data: { name: input.name, percent: input.percent, isActive: false },
      });
    }),

  globalDiscountActivate: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Desactiva todos, activa solo el seleccionado
      await ctx.db.globalDiscount.updateMany({ data: { isActive: false } });
      const result = await ctx.db.globalDiscount.update({
        where: { id: input.id },
        data: { isActive: true },
      });
      revalidateTag(CACHE_TAGS.promos);
      return result;
    }),

  globalDiscountDeactivate: adminOrMarketing
    .mutation(async ({ ctx }) => {
      await ctx.db.globalDiscount.updateMany({ data: { isActive: false } });
      revalidateTag(CACHE_TAGS.promos);
      return { success: true };
    }),

  globalDiscountDelete: adminOrMarketing
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db.globalDiscount.delete({ where: { id: input.id } });
      revalidateTag(CACHE_TAGS.promos);
      return result;
    }),
});
