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

export const BUSINESS_CARD_PHONES_MAX = 4;

// Separa números escritos juntos en una misma casilla ("913 406 888 | 982 875 310").
export function splitPhones(raw: string): string[] {
  return raw.split(/\s*(?:[|/,;]|\sy\s|\sor\s)\s*/i).map((n) => n.trim()).filter(Boolean);
}

// Lista de números: se separan los escritos juntos y se descartan los vacíos y los repetidos.
const phoneList = z
  .array(z.string().trim().max(60))
  .default([])
  .transform((list) => {
    const seen = new Set<string>();
    return list.flatMap(splitPhones).filter((n) => {
      const digits = phoneDigits(n);
      if (!digits || seen.has(digits)) return false;
      seen.add(digits);
      return true;
    });
  })
  .pipe(z.array(z.string().max(30, "Número demasiado largo")).max(BUSINESS_CARD_PHONES_MAX, `Máximo ${BUSINESS_CARD_PHONES_MAX} números`));

export const BUSINESS_CARD_EMAILS_MAX = 4;

export const BUSINESS_CARD_TAGLINES = ["agency", "guide"] as const;
export type BusinessCardTagline = (typeof BUSINESS_CARD_TAGLINES)[number];

// Lista de correos: se separan los escritos juntos ("a@x.com, b@x.com") y se descartan vacíos y repetidos.
const emailList = z
  .array(z.string().trim().max(250))
  .default([])
  .transform((list) => {
    const seen = new Set<string>();
    return list
      .flatMap((v) => v.split(/[\s,;|/]+/))
      .map((v) => v.trim())
      .filter((v) => {
        const key = v.toLowerCase();
        if (!v || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  })
  .pipe(
    z
      .array(z.string().email("Correo inválido").max(120))
      .max(BUSINESS_CARD_EMAILS_MAX, `Máximo ${BUSINESS_CARD_EMAILS_MAX} correos`),
  );

// Las primeras tarjetas guardaban un solo número en `phone`/`whatsapp` y un solo `email`: se pasan a listas.
function upgradeLegacyCard(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const { phone, whatsapp, email, ...rest } = value as Record<string, unknown>;
  const out: Record<string, unknown> = { ...rest };
  if (out.phones === undefined && typeof phone === "string") out.phones = [phone];
  if (out.whatsapps === undefined && typeof whatsapp === "string") out.whatsapps = [whatsapp];
  if (out.emails === undefined && typeof email === "string") out.emails = [email];
  return out;
}

const businessCardObject = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "El enlace debe tener al menos 2 caracteres")
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Usa sólo minúsculas, números y guiones (ej. karina-lopez)"),
  name: z.string().trim().min(2, "Escribe el nombre").max(80),
  roleEs: optionalText(80),
  roleEn: optionalText(80),
  phones: phoneList,
  // Vacío = se usa el primer celular para WhatsApp.
  whatsapps: phoneList,
  emails: emailList,
  // Texto bajo el cargo: "Tour operadora y agencia de viajes en Perú" o "Guía oficial de turismo".
  tagline: z.enum(BUSINESS_CARD_TAGLINES).catch("agency").default("agency"),
  photoUrl: z.union([z.literal(""), z.string().url().startsWith("https://").max(1000)]).default(""),
  active: z.boolean().default(true),
});

export const businessCardSchema = z.preprocess(upgradeLegacyCard, businessCardObject);

export type BusinessCard = z.infer<typeof businessCardObject>;

// Números para WhatsApp: los propios, o el primer celular si no se puso ninguno.
export function cardWhatsapps(card: Pick<BusinessCard, "phones" | "whatsapps">): string[] {
  return card.whatsapps.length > 0 ? card.whatsapps : card.phones.slice(0, 1);
}

// "+51 913 406 888" para celulares peruanos; el resto, "+" y los dígitos.
export function formatPhone(raw: string): string {
  const digits = phoneDigits(raw);
  if (digits.length === 11 && digits.startsWith("519")) return `+51 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  return digits ? `+${digits}` : raw;
}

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
  const phones = card.phones.map(phoneDigits).filter(Boolean);
  phones.forEach((digits, i) => lines.push(`TEL;TYPE=CELL,VOICE${i === 0 ? ",PREF" : ""}:+${digits}`));
  for (const digits of card.whatsapps.map(phoneDigits)) {
    if (digits && !phones.includes(digits)) lines.push(`TEL;TYPE=CELL:+${digits}`);
  }
  card.emails.forEach((email, i) => lines.push(`EMAIL;TYPE=INTERNET,WORK${i === 0 ? ",PREF" : ""}:${email}`));
  lines.push(`URL:${opts.website}`);
  lines.push(`NOTE:${escapeVCard(`Tarjeta digital: ${opts.cardUrl}`)}`);
  if (opts.photo) lines.push(`PHOTO;ENCODING=b;TYPE=${opts.photo.type}:${opts.photo.base64}`);
  lines.push("END:VCARD");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
