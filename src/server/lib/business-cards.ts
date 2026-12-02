import "server-only";
import { getCachedSettings } from "./cache";
import { BUSINESS_CARDS_SETTING_KEY, parseBusinessCards, type BusinessCard } from "@/lib/business-cards";

// Tarjeta activa por su enlace; las desactivadas responden 404 igual que las que no existen.
export async function getActiveBusinessCard(slug: string): Promise<BusinessCard | null> {
  const settings = await getCachedSettings();
  const cards = parseBusinessCards(settings[BUSINESS_CARDS_SETTING_KEY]);
  return cards.find((c) => c.slug === slug && c.active) ?? null;
}

export async function getSocialLinks(): Promise<{ instagram: string; facebook: string; tiktok: string }> {
  const settings = await getCachedSettings();
  const pick = (key: string, fallback: string) => {
    const v = settings[key];
    return typeof v === "string" && v.startsWith("https://") ? v : fallback;
  };
  return {
    instagram: pick("instagramUrl", "https://www.instagram.com/likeinhouseperu"),
    facebook: pick("facebookUrl", "https://www.facebook.com/likeinhouseperu"),
    tiktok: pick("tiktokUrl", "https://www.tiktok.com/@likeinhouseperu"),
  };
}
