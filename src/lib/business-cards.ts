// Tarjetas de presentación digitales del equipo (likeinhouseperu.com/tarjeta/<slug>).
// Viven fuera de la web pública: sin menú ni pie, sin indexar, y se editan en Contenido > Tarjetas.
import { z } from "zod";

export const BUSINESS_CARDS_SETTING_KEY = "businessCards";
export const BUSINESS_CARDS_MAX = 30;
export const BUSINESS_CARD_ROUTE = "/tarjeta";
// Única cuenta que puede crear, editar, activar o borrar tarjetas (el resto del panel sólo las ve).
export const BUSINESS_CARDS_MANAGER_EMAIL = "desarrollador@likeinhouseperu.com";

export function canManageBusinessCards(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase() === BUSINESS_CARDS_MANAGER_EMAIL;
}

const optionalText = (max: number) => z.string().trim().max(max).default("");

export const businessCardSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "El enlace debe tener al menos 2 caracteres")
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa sólo minúsculas, números y guiones (ej. karina-lopez)"),
  name: z.string().trim().min(2, "Escribe el nombre").max(80),
  roleEs: optionalText(80),
  roleEn: optionalText(80),
  phone: optionalText(30),
  whatsapp: optionalText(30),
  email: z.union([z.literal(""), z.string().trim().email("Correo inválido").max(120)]).default(""),
  photoUrl: z.union([z.literal(""), z.string().url().startsWith("https://").max(1000)]).default(""),
  active: z.boolean().default(true),
});

export type BusinessCard = z.infer<typeof businessCardSchema>;

export const businessCardsSchema = z
  .array(businessCardSchema)
  .max(BUSINESS_CARDS_MAX)
  .superRefine((cards, ctx) => {
    const seen = new Set<string>();
    cards.forEach((card, i) => {
      if (seen.has(card.slug)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, "slug"], message: `El enlace "${card.slug}" ya está en uso` });
      }
      seen.add(card.slug);
    });
  });

// Lee el Setting tolerando datos viejos o mal formados: descarta las tarjetas inválidas.
export function parseBusinessCards(value: unknown): BusinessCard[] {
  if (!Array.isArray(value)) return [];
  const cards: BusinessCard[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const parsed = businessCardSchema.safeParse(item);
    if (parsed.success && !seen.has(parsed.data.slug)) {
      seen.add(parsed.data.slug);
      cards.push(parsed.data);
    }
  }
  return cards;
}

export function slugifyName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

// Sólo dígitos, para wa.me y tel:. Un número de 9 dígitos que empieza con 9 es un celular peruano sin código.
export function phoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9 && digits.startsWith("9")) return `51${digits}`;
  return digits;
}

export function telHref(raw: string): string | null {
  const digits = phoneDigits(raw);
  return digits.length >= 6 ? `tel:+${digits}` : null;
}

export function whatsappHref(raw: string, text?: string): string | null {
  const digits = phoneDigits(raw);
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

// vCard 3.0: la versión que mejor leen iPhone, Android y Outlook.
function escapeVCard(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

// Las líneas de más de 75 bytes se doblan (RFC 2425), importante para la foto en base64.
function foldLine(line: string): string {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(` ${line.slice(i, i + 74)}`);
  return parts.join("\r\n");
}

export function buildVCard(
  card: BusinessCard,
  opts: { company: string; cardUrl: string; website: string; photo?: { base64: string; type: "JPEG" | "PNG" } },
): string {
  const [first, ...rest] = card.name.split(/\s+/);
  const last = rest.join(" ");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
    `FN:${escapeVCard(card.name)}`,
    `ORG:${escapeVCard(opts.company)}`,
  ];
  if (card.roleEs) lines.push(`TITLE:${escapeVCard(card.roleEs)}`);
  const phone = phoneDigits(card.phone);
  const whatsapp = phoneDigits(card.whatsapp);
  if (phone) lines.push(`TEL;TYPE=CELL,VOICE:+${phone}`);
  if (whatsapp && whatsapp !== phone) lines.push(`TEL;TYPE=CELL:+${whatsapp}`);
  if (card.email) lines.push(`EMAIL;TYPE=INTERNET,WORK:${card.email}`);
  lines.push(`URL:${opts.website}`);
  lines.push(`NOTE:${escapeVCard(`Tarjeta digital: ${opts.cardUrl}`)}`);
  if (opts.photo) lines.push(`PHOTO;ENCODING=b;TYPE=${opts.photo.type}:${opts.photo.base64}`);
  lines.push("END:VCARD");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
