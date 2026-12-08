import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { TRAVELER_GROUPS, type TravelerGroup } from "@/lib/family-travelers";
import { FamilyIcon, type FamilyIconName } from "@/components/familia/family-icons";
import { SectionHeading } from "@/components/familia/section-heading";

// Mismo ícono y color que en "¿Quiénes viajan?".
const LOOK: Record<TravelerGroup, { icon: FamilyIconName; color: string }> = {
  bebes: { icon: "stroller", color: "#E0A126" },
  peques: { icon: "kite", color: "#FC451F" },
  ninos: { icon: "cube", color: "#2F7FD8" },
  adolescentes: { icon: "mountain", color: "#15A58E" },
  abuelos: { icon: "tea", color: "#441514" },
};

// "Incluido en tu viaje": lo que damos a cada integrante de la familia (textos en familia.perks_items).
export async function FamilyPerks({ locale, compact = false }: { locale: string; compact?: boolean }) {
  const t = await getTranslations({ locale, namespace: "familia" });
  const items = t.raw("perks_items") as Record<TravelerGroup, string[]>;

  return (
    <section className={compact ? "bg-white py-16" : "bg-white py-24 lg:py-28"} aria-labelledby="family-perks">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-12">
        <SectionHeading id="family-perks" eyebrow={t("perks_eyebrow")} title={t("perks_title_1")} accent={t("perks_title_2")} text={t("perks_text")} />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {TRAVELER_GROUPS.map(({ key }) => {
            const look = LOOK[key];
            return (
              <li key={key} className="rounded-[1.75rem] border border-gray-100 bg-[#faf8f5] p-6">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${look.color}1A`, color: look.color }}
                  >
                    <FamilyIcon name={look.icon} className="h-6 w-6" />
                  </span>
                  <div>
                    <h3 className="font-heading text-base font-bold leading-tight text-brand-darkRed">{t(`who_${key}`)}</h3>
                    <p className="text-xs text-gray-500">{t(`who_${key}_ages`)}</p>
                  </div>
                </div>
                <ul className="mt-5 space-y-2.5">
                  {(items[key] ?? []).map((perk) => (
                    <li key={perk} className="flex gap-2 text-sm leading-snug text-gray-600">
                      <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: look.color }} aria-hidden="true" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
