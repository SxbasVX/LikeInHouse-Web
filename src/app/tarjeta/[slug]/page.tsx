import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowUpRight, Mail, Phone, UserPlus } from "lucide-react";
import { BUSINESS_CARD_ROUTE, cardWhatsapps, formatPhone, telHref, whatsappHref } from "@/lib/business-cards";
import { getBaseUrl } from "@/lib/seo";
import { DEFAULT_HERO_IMAGE } from "@/lib/site-images";
import { getActiveBusinessCard, getSocialLinks } from "@/server/lib/business-cards";
import { qrSvg } from "@/server/lib/qr";
import { CARD_COPY, getCardLocale } from "@/components/tarjeta/card-copy";
import { ShareCardButton } from "@/components/tarjeta/share-button";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const card = await getActiveBusinessCard(slug);
  if (!card) return { title: "Like In House" };
  const locale = await getCardLocale();
  const role = (locale === "en" && card.roleEn) || card.roleEs;
  const title = `${card.name} · Like In House`;
  const tagline = CARD_COPY[locale].tagline[card.tagline];
  const description = role ? `${role} · ${tagline}` : tagline;
  return {
    title,
    description,
    openGraph: { title, description, images: card.photoUrl ? [card.photoUrl] : ["/Logo-Cuadrado.png"] },
  };
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

const btnBase =
  "inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-[15px] font-bold transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2";

const SOCIAL_ICONS = {
  instagram:
    "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z",
  facebook:
    "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z",
  tiktok:
    "M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z",
} as const;

export default async function BusinessCardPage({ params }: Props) {
  const { slug } = await params;
  const card = await getActiveBusinessCard(slug);
  if (!card) notFound();

  const locale = await getCardLocale();
  const t = CARD_COPY[locale];
  const role = (locale === "en" && card.roleEn) || card.roleEs;
  const baseUrl = getBaseUrl();
  const cardUrl = `${baseUrl}${BUSINESS_CARD_ROUTE}/${card.slug}`;
  // Con un solo número el botón lleva el texto corto; con varios, cada botón muestra su número.
  const was = cardWhatsapps(card).flatMap((n) => {
    const href = whatsappHref(n, t.whatsappText);
    return href ? [{ href, number: formatPhone(n) }] : [];
  });
  const tels = card.phones.flatMap((n) => {
    const href = telHref(n);
    return href ? [{ href, number: formatPhone(n) }] : [];
  });
  // Un celular y correo van lado a lado; con varios celulares cada uno ocupa su fila.
  const callsInline = tels.length <= 1;
  const socials = await getSocialLinks();
  const qr = await qrSvg(cardUrl);

  return (
    <main className="relative flex min-h-screen items-start justify-center sm:items-center sm:px-4 sm:py-10">
      {/* Fondo de escritorio: la foto de la marca, oscurecida */}
      <div className="pointer-events-none fixed inset-0 hidden sm:block" aria-hidden="true">
        <Image src={DEFAULT_HERO_IMAGE} alt="" fill className="object-cover opacity-40" sizes="100vw" priority />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1C0D0C]/60 to-[#1C0D0C]/90" />
      </div>

      <article className="relative w-full max-w-md overflow-hidden bg-[#faf8f5] shadow-2xl sm:rounded-[2.5rem]">
        {/* Portada con la foto de la marca y ola, como el inicio de la web */}
        <header className="relative h-48 overflow-hidden bg-black">
          <Image src={DEFAULT_HERO_IMAGE} alt="" fill priority className="object-cover" sizes="448px" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/20 to-black/40" />
          <Image src="/Logo.svg" alt="Like In House" width={200} height={51} className="absolute left-6 top-6 h-auto w-32" />
          <svg viewBox="0 0 448 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-12 w-full" aria-hidden="true">
            <path d="M0 60 L448 60 L448 22 C340 -4 240 -4 150 26 C90 46 40 44 0 30 Z" fill="#faf8f5" />
          </svg>
        </header>

        <div className="relative -mt-20 px-6 pb-8 text-center">
          <div className="mx-auto h-32 w-32 overflow-hidden rounded-full border-[5px] border-[#faf8f5] bg-brand-teal shadow-lg">
            {card.photoUrl ? (
              <Image src={card.photoUrl} alt={card.name} width={256} height={256} className="h-full w-full object-cover" priority />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-heading text-4xl font-bold text-white">
                {initials(card.name)}
              </span>
            )}
          </div>

          <h1 className="mt-5 font-heading text-[1.75rem] font-bold leading-tight text-brand-darkRed">{card.name}</h1>
          {role && <p className="mt-1 font-serif text-xl italic text-brand-orange">{role}</p>}
          {/* La marca ya está en el logo de la portada: aquí sólo la descripción */}
          <p className="mt-3 text-[11px] font-semibold uppercase leading-relaxed tracking-[0.12em] text-brand-teal sm:text-xs sm:tracking-[0.16em]">
            {t.tagline[card.tagline]}
          </p>

          <div className="mt-8 space-y-3">
            {was.map(({ href, number }) => (
              <a key={href} href={href} target="_blank" rel="noopener noreferrer" className={`${btnBase} bg-brand-orange text-white shadow-[0_8px_20px_-10px_rgb(var(--brand-orange-rgb)/0.8)] hover:bg-brand-darkRed`}>
                {was.length > 1 ? (
                  <span>
                    WhatsApp <span className="font-normal opacity-90">· {number}</span>
                  </span>
                ) : (
                  t.whatsapp
                )}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            ))}

            {(tels.length > 0 || card.emails.length > 0) && (
              <div className={`grid gap-3 ${callsInline && tels.length === 1 && card.emails.length === 1 ? "grid-cols-2" : "grid-cols-1"}`}>
                {tels.map(({ href, number }) => (
                  <a key={href} href={href} className={`${btnBase} border border-gray-200 bg-white text-brand-darkRed hover:border-brand-darkRed`}>
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    {callsInline ? t.call : <span>{t.call} <span className="font-normal text-gray-500">· {number}</span></span>}
                  </a>
                ))}
                {card.emails.map((email) => (
                  <a key={email} href={`mailto:${email}`} className={`${btnBase} min-w-0 border border-gray-200 bg-white text-brand-darkRed hover:border-brand-darkRed`}>
                    <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {card.emails.length > 1 ? <span className="truncate font-normal">{email}</span> : t.email}
                  </a>
                ))}
              </div>
            )}

            <a href={`${BUSINESS_CARD_ROUTE}/${card.slug}/vcard`} className={`${btnBase} bg-brand-darkRed text-white hover:bg-[#1C0D0C]`}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {t.save}
            </a>
          </div>

          <a
            href={`${baseUrl}/${locale}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex items-center gap-1 text-sm font-semibold text-brand-darkRed underline decoration-brand-orange decoration-2 underline-offset-4 hover:text-brand-orange"
          >
            {t.website}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <ul className="mt-5 flex justify-center gap-3">
            {(Object.keys(SOCIAL_ICONS) as (keyof typeof SOCIAL_ICONS)[]).map((key) => (
              <li key={key}>
                <a
                  href={socials[key]}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={key[0]!.toUpperCase() + key.slice(1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-darkRed shadow-sm ring-1 ring-gray-100 transition-colors hover:bg-brand-orange hover:text-white"
                >
                  <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-current" aria-hidden="true">
                    <path d={SOCIAL_ICONS[key]} />
                  </svg>
                </a>
              </li>
            ))}
          </ul>

          {/* QR para que otra persona la escanee desde esta pantalla */}
          <div className="mt-8 rounded-[2rem] bg-white p-6 shadow-sm ring-1 ring-gray-100">
            <div className="mx-auto w-40 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-3 text-sm text-gray-500">{t.scan}</p>
            <div className="mt-2">
              <ShareCardButton url={cardUrl} title={`${card.name} · Like In House`} label={t.share} copiedLabel={t.copied} />
            </div>
          </div>
        </div>

        <footer className="bg-[#1C0D0C] px-6 py-4 text-center text-xs text-white/60">likeinhouseperu.com</footer>
      </article>
    </main>
  );
}
