import { describe, it, expect } from "vitest";
import {
  FAMILY_GALLERY_MAX,
  FAMILY_IMAGES_SETTING_KEY,
  FAMILY_PREVIEW_TOKEN_KEY,
  FAMILY_SITE_SETTING_KEY,
  parseFamilySiteImages,
  isFamilyFaq,
  isFamilyHost,
  isFamilySitePublished,
  parseFamilySiteSetting,
} from "../family-site";
import { familyAgesError, tourUpdateSchema } from "../validators/tour";

describe("isFamilyHost", () => {
  it("reconoce el subdominio familiar en producción y en desarrollo", () => {
    expect(isFamilyHost("familia.likeinhouseperu.com")).toBe(true);
    expect(isFamilyHost("FAMILIA.likeinhouseperu.com")).toBe(true);
    expect(isFamilyHost("familia.localhost:3000")).toBe(true);
  });

  it("no confunde la web general, el panel ni dominios parecidos", () => {
    expect(isFamilyHost("likeinhouseperu.com")).toBe(false);
    expect(isFamilyHost("panel.likeinhouseperu.com")).toBe(false);
    expect(isFamilyHost("familia.likeinhouseperu.com.evil.com")).toBe(false);
    expect(isFamilyHost("")).toBe(false);
  });
});

describe("parseFamilySiteSetting", () => {
  it("queda en borrador si no hay ajustes", () => {
    expect(parseFamilySiteSetting({})).toEqual({ published: false, previewToken: null });
  });

  it("sólo cuenta como publicada con published === true", () => {
    expect(parseFamilySiteSetting({ [FAMILY_SITE_SETTING_KEY]: { published: true } }).published).toBe(true);
    expect(parseFamilySiteSetting({ [FAMILY_SITE_SETTING_KEY]: { published: "true" } }).published).toBe(false);
    expect(parseFamilySiteSetting({ [FAMILY_SITE_SETTING_KEY]: true }).published).toBe(false);
  });

  it("ignora tokens de vista previa demasiado cortos", () => {
    expect(parseFamilySiteSetting({ [FAMILY_PREVIEW_TOKEN_KEY]: "corto" }).previewToken).toBeNull();
    const token = "x".repeat(32);
    expect(parseFamilySiteSetting({ [FAMILY_PREVIEW_TOKEN_KEY]: token }).previewToken).toBe(token);
  });

  it("isFamilySitePublished tolera ajustes vacíos", () => {
    expect(isFamilySitePublished(undefined)).toBe(false);
    expect(isFamilySitePublished(null)).toBe(false);
    expect(isFamilySitePublished({ [FAMILY_SITE_SETTING_KEY]: { published: true } })).toBe(true);
  });
});

describe("familyAgesError", () => {
  it("acepta edades vacías o coherentes", () => {
    expect(familyAgesError({})).toBeNull();
    expect(familyAgesError({ minAge: 3, recommendedAgeMin: 4, recommendedAgeMax: 12 })).toBeNull();
    expect(familyAgesError({ recommendedAgeMin: 6, recommendedAgeMax: 6 })).toBeNull();
  });

  it("rechaza un rango invertido", () => {
    expect(familyAgesError({ recommendedAgeMin: 12, recommendedAgeMax: 4 })?.path).toBe("recommendedAgeMax");
  });

  it("rechaza una edad recomendada menor que la mínima", () => {
    expect(familyAgesError({ minAge: 5, recommendedAgeMin: 3 })?.path).toBe("recommendedAgeMin");
  });

  it("el esquema de edición limita las edades a 0-17", () => {
    expect(tourUpdateSchema.safeParse({ id: "t1", minAge: 18 }).success).toBe(false);
    expect(tourUpdateSchema.safeParse({ id: "t1", minAge: -1 }).success).toBe(false);
    expect(tourUpdateSchema.safeParse({ id: "t1", minAge: null, isFamily: true }).success).toBe(true);
  });
});

describe("isFamilyFaq", () => {
  it("acepta la categoría escrita de distintas formas", () => {
    expect(isFamilyFaq("familia")).toBe(true);
    expect(isFamilyFaq(" Familia ")).toBe(true);
    expect(isFamilyFaq("FAMILIA")).toBe(true);
  });
  it("las FAQ sin categoría o de otra categoría son de la web general", () => {
    expect(isFamilyFaq(null)).toBe(false);
    expect(isFamilyFaq("")).toBe(false);
    expect(isFamilyFaq("Pagos")).toBe(false);
  });
});

describe("parseFamilySiteImages", () => {
  it("sin ajuste no hay fotos", () => {
    expect(parseFamilySiteImages({})).toEqual({ hero: null, gallery: [], generations: { kids: null, teens: null, parents: null, grandparents: null } });
    expect(parseFamilySiteImages(undefined).gallery).toEqual([]);
  });
  it("acepta sólo URLs https y respeta el máximo", () => {
    const urls = Array.from({ length: 12 }, (_, i) => `https://res.cloudinary.com/x/${i}.jpg`);
    const out = parseFamilySiteImages({
      [FAMILY_IMAGES_SETTING_KEY]: { hero: "javascript:alert(1)", gallery: ["http://inseguro.jpg", 5, ...urls] },
    });
    expect(out.hero).toBeNull();
    expect(out.gallery).toHaveLength(FAMILY_GALLERY_MAX);
    expect(out.gallery[0]).toEqual({ url: urls[0], caption: "" });
  });
  it("lee leyendas y acepta el formato anterior de sólo URL", () => {
    const out = parseFamilySiteImages({
      [FAMILY_IMAGES_SETTING_KEY]: {
        hero: null,
        gallery: ["https://res.cloudinary.com/a.jpg", { url: "https://res.cloudinary.com/b.jpg", caption: "  Familia Rodríguez · Cusco  " }, { url: "ftp://x" }],
      },
    });
    expect(out.gallery).toEqual([
      { url: "https://res.cloudinary.com/a.jpg", caption: "" },
      { url: "https://res.cloudinary.com/b.jpg", caption: "Familia Rodríguez · Cusco" },
    ]);
  });
  it("lee las fotos de cada generación y descarta las inválidas", () => {
    const out = parseFamilySiteImages({
      [FAMILY_IMAGES_SETTING_KEY]: { generations: { kids: "https://res.cloudinary.com/k.jpg", teens: "http://inseguro.jpg", otro: "https://x.jpg" } },
    });
    expect(out.generations).toEqual({ kids: "https://res.cloudinary.com/k.jpg", teens: null, parents: null, grandparents: null });
  });
});

describe("aviso ¿Viajas en familia?", () => {
  it("está encendido salvo que se apague en el panel", async () => {
    const { isFamilyInviteEnabled } = await import("../family-site");
    expect(isFamilyInviteEnabled({})).toBe(true);
    expect(isFamilyInviteEnabled(null)).toBe(true);
    expect(isFamilyInviteEnabled({ familyInvite: { enabled: true } })).toBe(true);
    expect(isFamilyInviteEnabled({ familyInvite: { enabled: false } })).toBe(false);
  });
});
