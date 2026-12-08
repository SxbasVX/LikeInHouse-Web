import { headers } from "next/headers";

// Las tarjetas se abren desde un QR o un enlace sin idioma: se usa el idioma del teléfono.
export async function getCardLocale(): Promise<"es" | "en"> {
  const lang = (await headers()).get("accept-language")?.toLowerCase() ?? "";
  const first = lang.split(",")[0]?.trim() ?? "";
  return first && !first.startsWith("es") ? "en" : "es";
}

export const CARD_COPY = {
  es: {
    whatsapp: "Escríbeme por WhatsApp",
    whatsappText: "Hola, vi tu tarjeta de Like In House y quiero información sobre un viaje.",
    call: "Llamar",
    email: "Correo",
    save: "Guardar contacto",
    website: "Ver tours en likeinhouseperu.com",
    share: "Compartir tarjeta",
    copied: "Enlace copiado",
    scan: "Escanea para guardar esta tarjeta",
    tagline: { agency: "Tour operadora y agencia de viajes en Perú", guide: "Guía oficial de turismo" },
  },
  en: {
    whatsapp: "Message me on WhatsApp",
    whatsappText: "Hi, I saw your Like In House card and I'd like information about a trip.",
    call: "Call",
    email: "Email",
    save: "Save contact",
    website: "See tours at likeinhouseperu.com",
    share: "Share card",
    copied: "Link copied",
    scan: "Scan to save this card",
    tagline: { agency: "Tour operator & travel agency in Peru", guide: "Official tour guide" },
  },
} as const;
