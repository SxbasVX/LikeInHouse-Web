// Certificaciones y avales de la web (sección "Certificaciones" del inicio).
// Cada certificado ocupa un número: su logo va en el Setting `footerLogo<n>Url` y su enlace en
// `footerLogo<n>Link`. Los 6 primeros son fijos; los que se agregan desde el panel se guardan en
// `certificationExtras` con su nombre y número (7, 8, ...).

export interface CertificationSlot {
  slot: number;
  name: string;
  description: string;
}

export const BASE_CERTIFICATIONS: readonly CertificationSlot[] = [
  { slot: 1, name: "Mincetur", description: "Ministerio de Comercio Exterior y Turismo" },
  { slot: 2, name: "PromPerú", description: "Comisión de Promoción del Perú" },
  { slot: 3, name: "Y tú qué planes?", description: "Marca turística del Perú" },
  { slot: 4, name: "Gercetur Cusco", description: "Gerencia Regional de Comercio Exterior y Turismo" },
  { slot: 5, name: "Dircetur Tumbes", description: "Dirección Regional de Comercio Exterior y Turismo" },
  { slot: 6, name: "Certificado Caltur Oro", description: "Certificado Calidad Turística Oro" },
];

export const CERTIFICATION_EXTRAS_KEY = "certificationExtras";
export const CERTIFICATION_EXTRAS_MAX = 14;
export const CERTIFICATION_NAME_MAX = 80;

export const certImageKey = (slot: number) => `footerLogo${slot}Url`;
export const certLinkKey = (slot: number) => `footerLogo${slot}Link`;

/** Lee los certificados agregados desde el panel; ignora datos mal formados o repetidos. */
export function parseCertificationExtras(value: unknown): CertificationSlot[] {
  let raw = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>(BASE_CERTIFICATIONS.map((c) => c.slot));
  const out: CertificationSlot[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { slot, name, description } = item as Record<string, unknown>;
    if (typeof slot !== "number" || !Number.isInteger(slot) || slot <= BASE_CERTIFICATIONS.length || seen.has(slot)) continue;
    if (typeof name !== "string" || !name.trim()) continue;
    seen.add(slot);
    out.push({
      slot,
      name: name.trim().slice(0, CERTIFICATION_NAME_MAX),
      description: typeof description === "string" ? description.trim().slice(0, CERTIFICATION_NAME_MAX * 2) : "",
    });
    if (out.length >= CERTIFICATION_EXTRAS_MAX) break;
  }
  return out;
}

/** Siguiente número libre para un certificado nuevo. */
export function nextCertificationSlot(extras: CertificationSlot[]): number {
  return Math.max(BASE_CERTIFICATIONS.length, ...extras.map((c) => c.slot)) + 1;
}

/** Todos los certificados (fijos + agregados), en orden. */
export function allCertifications(settings: Record<string, unknown> | null | undefined): CertificationSlot[] {
  return [...BASE_CERTIFICATIONS, ...parseCertificationExtras(settings?.[CERTIFICATION_EXTRAS_KEY])];
}
