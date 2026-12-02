import { NextResponse } from "next/server";
import { BUSINESS_CARD_ROUTE } from "@/lib/business-cards";
import { getBaseUrl } from "@/lib/seo";
import { getActiveBusinessCard } from "@/server/lib/business-cards";
import { qrPng, qrSvg } from "@/server/lib/qr";

// QR para imprimir: /tarjeta/<slug>/qr (PNG 1024px) o ?format=svg (vector, para imprenta).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await getActiveBusinessCard(slug);
  if (!card) return new NextResponse("Not found", { status: 404 });

  const url = `${getBaseUrl()}${BUSINESS_CARD_ROUTE}/${card.slug}`;
  const format = new URL(req.url).searchParams.get("format");
  const download = new URL(req.url).searchParams.has("download");
  const common = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

  if (format === "svg") {
    return new NextResponse(await qrSvg(url, { margin: 2 }), {
      headers: {
        ...common,
        "Content-Type": "image/svg+xml",
        ...(download ? { "Content-Disposition": `attachment; filename="qr-${card.slug}.svg"` } : {}),
      },
    });
  }
  return new NextResponse(new Uint8Array(await qrPng(url)), {
    headers: {
      ...common,
      "Content-Type": "image/png",
      ...(download ? { "Content-Disposition": `attachment; filename="qr-${card.slug}.png"` } : {}),
    },
  });
}
