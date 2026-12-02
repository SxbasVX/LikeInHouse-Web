import type { Metadata, Viewport } from "next";
import { Montserrat, Lato, Playfair_Display } from "next/font/google";
import { getCardLocale } from "@/components/tarjeta/card-copy";
import "@/app/globals.css";

const montserrat = Montserrat({ subsets: ["latin"], display: "swap", variable: "--font-montserrat" });
const lato = Lato({ weight: ["300", "400", "700"], subsets: ["latin"], display: "swap", variable: "--font-lato" });
const playfair = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", variable: "--font-playfair" });

export const viewport: Viewport = { themeColor: "#1C0D0C", width: "device-width", initialScale: 1 };

// Tarjetas del equipo: fuera de la web pública y fuera de Google.
export const metadata: Metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
  icons: { icon: "/favicon.ico" },
};

export default async function BusinessCardLayout({ children }: { children: React.ReactNode }) {
  const locale = await getCardLocale();
  return (
    <html lang={locale} className={`${montserrat.variable} ${lato.variable} ${playfair.variable}`}>
      <body className="min-h-screen bg-[#1C0D0C] font-sans antialiased">{children}</body>
    </html>
  );
}
