import "server-only";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { getCachedSettings } from "./cache";
import { db } from "./db";
import {
  FAMILY_PREVIEW_COOKIE,
  getFamilyBaseUrl,
  parseFamilySiteSetting,
  type FamilySiteSetting,
} from "@/lib/family-site";

export async function getFamilySiteSetting(): Promise<FamilySiteSetting> {
  const settings = await getCachedSettings();
  return parseFamilySiteSetting(settings);
}

export function previewTokenMatches(expected: string | null, given: string | null | undefined): boolean {
  if (!expected || !given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface FamilySiteAccess {
  published: boolean;
  /** Puede ver la web: está publicada o trae la cookie de vista previa válida. */
  canView: boolean;
  /** Está viendo una vista previa de una web aún no publicada. */
  isPreview: boolean;
}

/**
 * Un tour "Familia" no existe en la web general. Si la web familiar está publicada, su URL general lleva allí
 * (enlaces viejos, Google); si sigue en borrador, no hay a dónde llevar al público.
 */
export async function familyTourUrl(slug: string, locale: string): Promise<string | null> {
  const [setting, tour] = await Promise.all([
    getFamilySiteSetting(),
    db.tour.findFirst({ where: { slug, status: "PUBLISHED", isActive: true, isFamily: true }, select: { slug: true } }),
  ]);
  if (!tour || !setting.published) return null;
  return `${getFamilyBaseUrl()}/${locale}/tours/${encodeURIComponent(tour.slug)}`;
}

/** Decide si quien visita puede ver la web familiar. Mientras no se publique, sólo con el enlace de vista previa. */
export async function getFamilySiteAccess(): Promise<FamilySiteAccess> {
  const setting = await getFamilySiteSetting();
  if (setting.published) return { published: true, canView: true, isPreview: false };
  const cookieStore = await cookies();
  const ok = previewTokenMatches(setting.previewToken, cookieStore.get(FAMILY_PREVIEW_COOKIE)?.value);
  return { published: false, canView: ok, isPreview: ok };
}
