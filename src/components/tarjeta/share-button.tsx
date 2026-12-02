"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

// Usa el menú de compartir del teléfono; en computadora copia el enlace.
export function ShareCardButton({ url, title, label, copiedLabel }: { url: string; title: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);

  async function onShare() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(label, url);
    }
  }

  return (
    <button
      type="button"
      onClick={onShare}
      className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-darkRed transition-colors hover:bg-brand-darkRed/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange"
    >
      {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Share2 className="h-4 w-4" aria-hidden="true" />}
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </button>
  );
}
