import "server-only";
import QRCode from "qrcode";

// QR con los colores de la marca. Nivel M: se lee bien impreso pequeño o en pantalla.
export function qrSvg(text: string, opts: { dark?: string; margin?: number } = {}): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: opts.margin ?? 1,
    color: { dark: opts.dark ?? "#1C0D0C", light: "#FFFFFF" },
  });
}

export function qrPng(text: string, width = 1024): Promise<Buffer> {
  return QRCode.toBuffer(text, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 2,
    width,
    color: { dark: "#1C0D0C", light: "#FFFFFF" },
  });
}
