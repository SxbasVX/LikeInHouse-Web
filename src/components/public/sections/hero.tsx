"use client";

import { DEFAULT_HERO_IMAGE } from "@/lib/site-images";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { ArrowUpRight, Search } from "lucide-react";
import Image from "next/image";

const DEFAULT_HERO_BG = DEFAULT_HERO_IMAGE;

// Destinos para filtro rápido. `destination` se envía como ?destination= y el server
// hace contains-insensitive sobre Tour.destination; `label` es lo que se lee en el botón.
const QUICK_DESTINATIONS = [
  { label: "Cusco", destination: "Cusco" },
  { label: "Machu Picchu", destination: "Machu Picchu" },
  { label: "Lima", destination: "Lima" },
  { label: "Ica", destination: "Ica" },
  { label: "Arequipa", destination: "Arequipa" },
  { label: "Puno", destination: "Puno" },
  { label: "Huaraz", destination: "Huaraz" },
  { label: "Tumbes", destination: "Tumbes" },
  // Los tours de Lambayeque están registrados en la ciudad "Chiclayo".
  { label: "Lambayeque", destination: "Chiclayo" },
  { label: "Trujillo", destination: "Trujillo" },
  // Los tours de Tambopata están registrados en la ciudad "Puerto Maldonado".
  { label: "Tambopata", destination: "Puerto Maldonado" },
  { label: "La Paz (Bolivia)", destination: "La Paz" },
  { label: "Uyuni (Bolivia)", destination: "Uyuni" },
];

interface HeroProps {
  title?: string;
  subtitle?: string;
  imageUrl?: string;
}

export function HeroSection({ title, subtitle, imageUrl }: HeroProps = {}) {
  const t = useTranslations("home");
  const router = useRouter();
  const [query, setQuery] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/tours?search=${encodeURIComponent(q)}` : "/tours");
  }

  function handleQuickDestination(destination: string) {
    router.push(`/tours?destination=${encodeURIComponent(destination)}`);
  }

  return (
    <section className="relative -mt-20 min-h-screen overflow-hidden bg-black flex flex-col">

      {/* Background Image */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <Image
          src={imageUrl || DEFAULT_HERO_BG}
          alt="Peru inmersive landscape"
          fill
          priority
          className="object-cover scale-105 animate-[pulse_40s_ease-in-out_infinite]"
          sizes="100vw"
        />
        {/* Overlay neutro oscuro — sin tinte azulado, la foto domina */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/35 to-black/80" />
      </div>

      {/* Glow naranja difuso — el acento */}
      <div className="absolute bottom-40 left-1/2 -translate-x-1/2 w-[600px] h-[200px] rounded-full bg-brand-orange/15 blur-3xl pointer-events-none z-10" />

      {/* ── Onda decorativa superior ── */}
      <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
        <svg viewBox="0 0 1440 120" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full" preserveAspectRatio="none">
          <path d="M0 0 L1440 0 L1440 40 Q1080 120 720 60 Q360 0 0 80 Z" fill="#FC451F" fillOpacity="0.12" />
        </svg>
      </div>

      {/* Main centered content */}
      <div className="relative z-20 flex-1 flex flex-col items-center justify-center text-center px-4 w-full pt-24 pb-28 sm:pt-28 sm:pb-32 lg:pt-36 lg:pb-40 pointer-events-none">

        {/* Badge */}
        <div
          className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 sm:px-5 py-1.5 sm:py-2 backdrop-blur-md mb-6 sm:mb-8"
          style={{ opacity: 0, animation: "hero-reveal 0.7s cubic-bezier(0.16,1,0.3,1) 200ms forwards" }}
        >
          <span className="h-2 w-2 rounded-full bg-brand-orange animate-pulse" />
          <span className="text-[11px] sm:text-sm font-semibold tracking-wide uppercase text-white">
            {t("hero_badge")}
          </span>
        </div>

        {/* Title */}
        <h1
          className="font-heading font-bold leading-[1.05] sm:leading-[1.1] tracking-tight mb-5 sm:mb-6 max-w-5xl overflow-hidden px-2"
          style={{
            fontSize: "clamp(2.1rem, 9vw, 6.5rem)",
            textShadow: "0 2px 12px rgba(0,0,0,0.4)",
          }}
        >
          {/* "Tu próxima historia" — itálica naranja */}
          <span
            className="font-serif italic font-normal text-brand-orange block"
            style={{ opacity: 0, animation: "hero-title 0.85s cubic-bezier(0.16,1,0.3,1) 380ms forwards" }}
          >
            {t("hero_title_1")} {t("hero_title_2")}
          </span>
          {/* "comienza en Perú" — blanco */}
          <span
            className="text-white block"
            style={{ opacity: 0, animation: "hero-title 0.85s cubic-bezier(0.16,1,0.3,1) 530ms forwards" }}
          >
            {t("hero_title_3")}
          </span>
        </h1>

        {/* Subtítulo cálido */}
        <p
          className="text-white/80 text-sm sm:text-lg lg:text-xl font-light max-w-xl mb-7 sm:mb-10 leading-relaxed px-4"
          style={{ opacity: 0, animation: "hero-reveal 0.7s cubic-bezier(0.16,1,0.3,1) 700ms forwards" }}
        >
          {t("hero_subtitle", { fallback: "Viajes pensados para familias, amigos y aventureros que quieren vivir el Perú de verdad." })}
        </p>

        {/* Search bar */}
        <div
          className="pointer-events-auto w-full max-w-3xl"
          style={{ opacity: 0, animation: "hero-reveal 0.7s cubic-bezier(0.16,1,0.3,1) 880ms forwards" }}
        >
          <form
            onSubmit={handleSearch}
            className="flex items-center gap-0 rounded-2xl bg-white p-1.5 sm:p-2 shadow-[0_8px_30px_rgba(0,0,0,0.35)]"
          >
            <div className="flex-1 flex items-center gap-2 sm:gap-3 pl-3 sm:pl-4 min-w-0">
              <Search className="h-4 w-4 sm:h-5 sm:w-5 text-gray-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search_placeholder", { fallback: "Destino, tour o actividad..." })}
                className="flex-1 bg-transparent text-gray-900 placeholder:text-gray-400 text-sm sm:text-base lg:text-lg outline-none py-3 sm:py-3.5 min-w-0 font-medium"
              />
            </div>
            <button
              type="submit"
              aria-label={t("hero_cta", { fallback: "Explorar" })}
              className="shrink-0 rounded-xl bg-brand-orange hover:bg-[#e33e1a] flex items-center gap-2 text-white font-bold transition-all hover:scale-[1.02] shadow-[0_0_16px_rgba(252,69,31,0.35)] px-3.5 py-3 sm:px-7 sm:py-3.5 text-sm sm:text-base"
            >
              <span className="hidden sm:inline">{t("hero_cta", { fallback: "Explorar" })}</span>
              <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </form>

          {/* Filtro rápido por región — scroll horizontal en mobile, wrap en desktop */}
          <div
            className="mt-4 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto sm:overflow-visible scrollbar-hide"
            style={{ opacity: 0, animation: "hero-fade 0.6s ease-out 1100ms forwards" }}
          >
            <div className="flex sm:flex-wrap sm:justify-center gap-2 w-max sm:w-auto">
              {QUICK_DESTINATIONS.map(({ label, destination }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleQuickDestination(destination)}
                  className="shrink-0 rounded-full px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-medium transition-all backdrop-blur-md border border-white/40 bg-white/10 text-white hover:bg-brand-orange hover:border-brand-orange whitespace-nowrap"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Onda decorativa inferior (branding) ── */}
      <div className="absolute bottom-0 left-0 right-0 z-10 pointer-events-none">
        <svg viewBox="0 0 1440 90" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full" preserveAspectRatio="none">
          <path d="M0 90 L1440 90 L1440 50 Q1080 0 720 40 Q360 80 0 20 Z" fill="white" fillOpacity="1" />
        </svg>
      </div>

    </section>
  );
}
