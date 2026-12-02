import { describe, expect, it } from "vitest";
import {
  buildVCard,
  businessCardSchema,
  businessCardsSchema,
  parseBusinessCards,
  phoneDigits,
  slugifyName,
  telHref,
  whatsappHref,
} from "../business-cards";

const card = businessCardSchema.parse({ slug: "karina", name: "Karina López Pérez", roleEs: "Asesora de viajes", phone: "913 406 888" });

describe("tarjetas de presentación", () => {
  it("crea el enlace a partir del nombre sin tildes ni espacios", () => {
    expect(slugifyName("  María José Ñahui ")).toBe("maria-jose-nahui");
  });

  it("agrega el 51 a celulares peruanos de 9 dígitos y respeta números internacionales", () => {
    expect(phoneDigits("913 406 888")).toBe("51913406888");
    expect(phoneDigits("+51 913-406-888")).toBe("51913406888");
    expect(phoneDigits("+1 (305) 555-0100")).toBe("13055550100");
    expect(telHref("913406888")).toBe("tel:+51913406888");
    expect(whatsappHref("")).toBeNull();
    expect(whatsappHref("913406888", "Hola")).toBe("https://wa.me/51913406888?text=Hola");
  });

  it("rechaza enlaces con mayúsculas o espacios y enlaces repetidos", () => {
    expect(businessCardSchema.safeParse({ ...card, slug: "Karina López" }).success).toBe(false);
    expect(businessCardsSchema.safeParse([card, { ...card, name: "Otra" }]).success).toBe(false);
  });

  it("descarta tarjetas inválidas o repetidas al leer la configuración", () => {
    expect(parseBusinessCards("x")).toEqual([]);
    expect(parseBusinessCards([card, { slug: "!" }, card])).toHaveLength(1);
  });

  it("genera una vCard 3.0 con escapes y líneas dobladas", () => {
    const vcf = buildVCard(
      { ...card, roleEs: "Ventas; tours, Cusco" },
      { company: "Like In House", cardUrl: "https://likeinhouseperu.com/tarjeta/karina", website: "https://likeinhouseperu.com", photo: { base64: "A".repeat(200), type: "JPEG" } },
    );
    expect(vcf.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n")).toBe(true);
    expect(vcf).toContain("N:López Pérez;Karina;;;");
    expect(vcf).toContain(String.raw`TITLE:Ventas\; tours\, Cusco`);
    expect(vcf).toContain("TEL;TYPE=CELL,VOICE,PREF:+51913406888");
    expect(vcf.split("\r\n").every((l) => l.length <= 75)).toBe(true);
    expect(vcf.endsWith("END:VCARD\r\n")).toBe(true);
  });
});

describe("quién puede modificar las tarjetas", () => {
  it("sólo la cuenta de desarrollo, sin importar mayúsculas o espacios", async () => {
    const { canManageBusinessCards } = await import("../business-cards");
    expect(canManageBusinessCards(" Desarrollador@LikeInHousePeru.com ")).toBe(true);
    expect(canManageBusinessCards("admin@likeinhouseperu.com")).toBe(false);
    expect(canManageBusinessCards("desarrollador@likeinhouseperu.com.evil.com")).toBe(false);
    expect(canManageBusinessCards(null)).toBe(false);
  });
});

describe("varios números por tarjeta", () => {
  it("convierte las tarjetas antiguas de un solo número en listas", () => {
    expect(card.phones).toEqual(["913 406 888"]);
    expect(card.whatsapps).toEqual([]);
    expect(card).not.toHaveProperty("phone");
  });

  it("descarta casillas vacías y el mismo número escrito de otra forma", () => {
    const c = businessCardSchema.parse({ ...card, phones: ["913 406 888", "", "+51 913-406-888", "984 111 222"] });
    expect(c.phones).toEqual(["913 406 888", "984 111 222"]);
  });

  it("no acepta más de 4 números", () => {
    const phones = ["911111111", "922222222", "933333333", "944444444", "955555555"];
    expect(businessCardSchema.safeParse({ ...card, phones }).success).toBe(false);
  });

  it("usa el primer celular para WhatsApp cuando no hay uno propio", async () => {
    const { cardWhatsapps, formatPhone } = await import("../business-cards");
    expect(cardWhatsapps({ phones: ["913406888", "984111222"], whatsapps: [] })).toEqual(["913406888"]);
    expect(cardWhatsapps({ phones: ["913406888"], whatsapps: ["984111222", "955000111"] })).toHaveLength(2);
    expect(formatPhone("913406888")).toBe("+51 913 406 888");
    expect(formatPhone("+1 305 555 0100")).toBe("+13055550100");
  });

  it("pone todos los números en el contacto sin repetirlos", () => {
    const c = businessCardSchema.parse({ ...card, phones: ["913406888", "984111222"], whatsapps: ["913406888", "955000111"] });
    const vcf = buildVCard(c, { company: "Like In House", cardUrl: "https://x/tarjeta/karina", website: "https://x" });
    expect(vcf.match(/^TEL/gm)).toHaveLength(3);
    expect(vcf).toContain("TEL;TYPE=CELL,VOICE:+51984111222");
    expect(vcf).toContain("TEL;TYPE=CELL:+51955000111");
  });
});

describe("números escritos juntos", () => {
  it("separa los números de una tarjeta antigua con dos números en la misma casilla", () => {
    const c = businessCardSchema.parse({ slug: "xiomara", name: "Xiomara", phone: "+51 913406888 | 982875310", whatsapp: "" });
    expect(c.phones).toEqual(["+51 913406888", "982875310"]);
  });

  it("separa con barra, coma, punto y coma o 'y'", async () => {
    const { splitPhones } = await import("../business-cards");
    expect(splitPhones("913406888 / 982875310, 984111222; 955000111")).toHaveLength(4);
    expect(splitPhones("913406888 y 982875310")).toEqual(["913406888", "982875310"]);
    expect(splitPhones("+51 913 406 888")).toEqual(["+51 913 406 888"]);
  });
});
