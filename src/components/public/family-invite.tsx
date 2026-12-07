"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { getFamilyBaseUrl, isFamilySitePublished, parseFamilySiteImages } from "@/lib/family-site";
import { FAMILY_DEFAULT_CARD_IMAGES } from "@/lib/site-images";

// Aviso de la web principal que invita a las familias a familia.likeinhouseperu.com.
// Sólo aparece si la web familiar está publicada, una vez cada 7 días por navegador,
// unos segundos después de entrar y nunca durante el pago.
const STORAGE_KEY = "lih_family_invite_seen";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const DELAY_MS = 4000;
const SKIP_PATHS = /\/(carrito|pagar|docs|libro-reclamaciones)(\/|$)/;

function recentlySeen(): boolean {
  try {
    const at = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_MS;
  } catch {
    return true; // sin almacenamiento no podemos recordar el cierre: mejor no insistir
  }
}

export function FamilyInvite() {
  const t = useTranslations("familyInvite");
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const { data: settings } = trpc.public.settings.useQuery(undefined, {
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const map = settings as Record<string, unknown> | null | undefined;
  const published = isFamilySitePublished(map);
  const skip = SKIP_PATHS.test(pathname ?? "");

  useEffect(() => {
    if (!published || skip || recentlySeen()) return;
    const id = window.setTimeout(() => setOpen(true), DELAY_MS);
    return () => window.clearTimeout(id);
  }, [published, skip]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close() {
    setOpen(false);
    try {
      localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch {
      /* navegación privada: no pasa nada */
    }
  }

  if (!open) return null;

  // Foto de una familia (la del hero de la web familiar suele ser un paisaje).
  const images = parseFamilySiteImages(map);
  const image = images.generations.parents ?? images.gallery[0]?.url ?? FAMILY_DEFAULT_CARD_IMAGES.parents;
  const href = `${getFamilyBaseUrl()}/${locale}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center" role="presentation">
      <button type="button" aria-label={t("close")} onClick={close} className="absolute inset-0 bg-black/50 backdrop-blur-[2px] motion-safe:animate-in motion-safe:fade-in" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="family-invite-title"
        className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-4 motion-safe:duration-300"
      >
        <div className="relative h-48 sm:h-56">
          <Image src={image} alt="" fill sizes="448px" className="object-cover object-[50%_75%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
          <span className="absolute bottom-4 left-5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
            {t("badge")}
          </span>
          <button
            type="button"
            onClick={close}
            aria-label={t("close")}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-6 pb-6 pt-5 text-center">
          <h2 id="family-invite-title" className="font-serif text-2xl font-bold italic text-brand-darkRed">
            {t("title")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-brand-darkRed/75">{t("text")}</p>
          <a
            href={href}
            onClick={close}
            className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-brand-teal px-6 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-darkTeal"
          >
            {t("cta")}
          </a>
          <button type="button" onClick={close} className="mt-3 text-sm font-medium text-brand-darkRed/60 underline-offset-4 hover:underline">
            {t("dismiss")}
          </button>
        </div>
      </div>
    </div>
  );
}
