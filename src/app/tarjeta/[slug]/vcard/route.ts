import { NextResponse } from "next/server";
import { BUSINESS_CARD_ROUTE, buildVCard, slugifyName } from "@/lib/business-cards";
import { getBaseUrl } from "@/lib/seo";
import { getActiveBusinessCard } from "@/server/lib/business-cards";

// La foto sólo se incrusta si viene de nuestro Cloudinary; se pide pequeña y en JPEG.
async function fetchPhoto(url: string): Promise<{ base64: string; type: "JPEG" } | undefined> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com" || !parsed.pathname.includes("/upload/")) {
      return undefined;
    }
    parsed.pathname = parsed.pathname.replace("/upload/", "/upload/c_fill,g_face,w_400,h_400,f_jpg,q_80/");
    const res = await fetch(parsed, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return undefined;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 300_000) return undefined;
    return { base64: buf.toString("base64"), type: "JPEG" };
  } catch {
    return undefined;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await getActiveBusinessCard(slug);
  if (!card) return new NextResponse("Not found", { status: 404 });

  const baseUrl = getBaseUrl();
  const vcard = buildVCard(card, {
    company: "Like In House",
    cardUrl: `${baseUrl}${BUSINESS_CARD_ROUTE}/${card.slug}`,
    website: baseUrl,
    photo: card.photoUrl ? await fetchPhoto(card.photoUrl) : undefined,
  });

  const filename = `${slugifyName(card.name) || card.slug}.vcf`;
  return new NextResponse(vcard, {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
