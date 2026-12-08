"use client";

import { useState } from "react";
import Image from "next/image";
import { Copy, Download, ExternalLink, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useToast } from "@/hooks/use-toast";
import { formatTrpcError } from "@/lib/trpc-error";
import {
  BUSINESS_CARD_EMAILS_MAX,
  BUSINESS_CARD_PHONES_MAX,
  BUSINESS_CARDS_MAX,
  businessCardSchema,
  formatPhone,
  slugifyName,
  type BusinessCard,
} from "@/lib/business-cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ImageUpload } from "@/components/ui/image-upload";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";

const EMPTY: BusinessCard = {
  slug: "",
  name: "",
  roleEs: "",
  roleEn: "",
  phones: [],
  whatsapps: [],
  emails: [],
  tagline: "agency",
  photoUrl: "",
  active: true,
};

// Tarjetas de presentación digitales del equipo: likeinhouseperu.com/tarjeta/<enlace>.
export function BusinessCardsPanel() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const list = trpc.content.businessCardsList.useQuery();
  const [editing, setEditing] = useState<{ index: number | null; card: BusinessCard } | null>(null);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);

  const save = trpc.content.businessCardsSave.useMutation({
    onSuccess: async () => {
      await utils.content.businessCardsList.invalidate();
    },
    onError: (error) => toast({ title: "Error", description: formatTrpcError(error), variant: "destructive" }),
  });

  const cards = list.data?.cards ?? [];
  const baseUrl = list.data?.baseUrl ?? "";
  // Sólo desarrollador@likeinhouseperu.com edita; el servidor también lo exige.
  const canEdit = list.data?.canEdit ?? false;

  // El error ya lo muestra onError; aquí sólo se informa si se guardó.
  async function persist(next: BusinessCard[], message: string): Promise<boolean> {
    try {
      await save.mutateAsync({ cards: next });
      toast({ title: message });
      return true;
    } catch {
      return false;
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Enlace copiado" });
    } catch {
      toast({ title: "Copia el enlace manualmente", description: text });
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>Tarjetas de presentación digitales</CardTitle>
          <CardDescription className="mt-1.5 max-w-2xl">
            Cada persona del equipo tiene su enlace (ej. likeinhouseperu.com/tarjeta/karina) con WhatsApp, llamada, correo,
            botón para guardar el contacto y su QR. No aparecen en el menú de la web ni en Google.
          </CardDescription>
        </div>
        {canEdit && (
          <Button onClick={() => setEditing({ index: null, card: EMPTY })} disabled={cards.length >= BUSINESS_CARDS_MAX}>
            <Plus className="mr-2 h-4 w-4" /> Nueva tarjeta
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {list.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        ) : list.error ? (
          <p className="text-sm text-destructive">{formatTrpcError(list.error)}</p>
        ) : cards.length === 0 ? (
          <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
            {canEdit ? <>Aún no hay tarjetas. Crea la primera con &quot;Nueva tarjeta&quot;.</> : "Aún no hay tarjetas."}
          </p>
        ) : (
          <ul className="divide-y rounded-md border">
            {cards.map((card, i) => {
              const url = `${baseUrl}/${card.slug}`;
              return (
                <li key={card.slug} className="flex flex-wrap items-center gap-4 p-4">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full bg-brand-teal">
                    {card.photoUrl ? (
                      <Image src={card.photoUrl} alt="" fill className="object-cover" sizes="48px" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
                        {card.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{card.name}</p>
                      {!card.active && <Badge variant="secondary">Desactivada</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {[card.roleEs || "Sin cargo", ...card.phones.map(formatPhone)].join(" · ")}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{url}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && (
                    <div className="mr-2 flex items-center gap-2">
                      <Switch
                        id={`active-${card.slug}`}
                        checked={card.active}
                        disabled={save.isPending}
                        onCheckedChange={(active) =>
                          persist(cards.map((c, j) => (j === i ? { ...c, active } : c)), active ? "Tarjeta activada" : "Tarjeta desactivada")
                        }
                      />
                      <Label htmlFor={`active-${card.slug}`} className="text-sm">Activa</Label>
                    </div>
                    )}
                    <Button variant="outline" size="sm" asChild disabled={!card.active}>
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-1.5 h-4 w-4" /> Ver
                      </a>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => copy(url)}>
                      <Copy className="mr-1.5 h-4 w-4" /> Copiar enlace
                    </Button>
                    {card.active && (
                      <>
                        <Button variant="outline" size="sm" asChild>
                          <a href={`${url}/qr?download`} download>
                            <Download className="mr-1.5 h-4 w-4" /> QR (PNG)
                          </a>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                          <a href={`${url}/qr?format=svg&download`} download title="Para imprenta: se amplía sin perder calidad">
                            <Download className="mr-1.5 h-4 w-4" /> QR (SVG)
                          </a>
                        </Button>
                      </>
                    )}
                    {canEdit && (
                      <>
                        <Button variant="ghost" size="icon" aria-label={`Editar ${card.name}`} onClick={() => setEditing({ index: i, card })}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Eliminar ${card.name}`} onClick={() => setDeleteIndex(i)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!canEdit && cards.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">Sólo la cuenta desarrollador@likeinhouseperu.com puede crear o modificar tarjetas.</p>
        )}
        {cards.some((c) => !c.active) && (
          <p className="mt-3 text-xs text-muted-foreground">Las tarjetas desactivadas muestran &quot;página no encontrada&quot; y su QR deja de funcionar hasta que las actives.</p>
        )}
      </CardContent>

      {canEdit && editing && (
        <BusinessCardDialog
          initial={editing.card}
          isNew={editing.index === null}
          baseUrl={baseUrl}
          takenSlugs={cards.filter((_, j) => j !== editing.index).map((c) => c.slug)}
          isSaving={save.isPending}
          onClose={() => setEditing(null)}
          onSave={async (card) => {
            const next = editing.index === null ? [...cards, card] : cards.map((c, j) => (j === editing.index ? card : c));
            if (await persist(next, editing.index === null ? "Tarjeta creada" : "Tarjeta guardada")) setEditing(null);
          }}
        />
      )}

      <ConfirmDialog
        open={deleteIndex !== null}
        onOpenChange={(o) => !o && setDeleteIndex(null)}
        title="¿Eliminar esta tarjeta?"
        description="Su enlace y su QR dejarán de funcionar. Si sólo quieres pausarla, mejor desactívala."
        confirmLabel="Eliminar"
        destructive
        isPending={save.isPending}
        onConfirm={async () => {
          if (deleteIndex === null) return;
          if (await persist(cards.filter((_, j) => j !== deleteIndex), "Tarjeta eliminada")) setDeleteIndex(null);
        }}
      />
    </Card>
  );
}

function BusinessCardDialog({
  initial,
  isNew,
  baseUrl,
  takenSlugs,
  isSaving,
  onClose,
  onSave,
}: {
  initial: BusinessCard;
  isNew: boolean;
  baseUrl: string;
  takenSlugs: string[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (card: BusinessCard) => Promise<void>;
}) {
  const [card, setCard] = useState<BusinessCard>(initial);
  // Al crear, el enlace sigue al nombre hasta que alguien lo edite a mano.
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Partial<Record<keyof BusinessCard, string>>>({});

  const set = <K extends keyof BusinessCard>(key: K, value: BusinessCard[K]) =>
    setCard((c) => {
      const next = { ...c, [key]: value };
      if (key === "name" && !slugTouched) next.slug = slugifyName(String(value));
      return next;
    });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = businessCardSchema.safeParse(card);
    const nextErrors: typeof errors = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof BusinessCard;
        nextErrors[key] ??= issue.message;
      }
    } else if (takenSlugs.includes(parsed.data.slug)) {
      nextErrors.slug = "Ese enlace ya lo usa otra tarjeta";
    }
    const hasNumber = [...card.phones, ...card.whatsapps].some((n) => n.trim());
    if (!hasNumber && !card.emails.some((m) => m.trim())) {
      nextErrors.phones = "Pon al menos un celular, WhatsApp o correo";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !parsed.success) return;
    await onSave(parsed.data);
  }

  const field = (key: keyof BusinessCard, label: string, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={`card-${key}`}>{label}</Label>
      <Input
        id={`card-${key}`}
        value={String(card[key] ?? "")}
        onChange={(e) => {
          if (key === "slug") setSlugTouched(true);
          set(key, e.target.value as never);
        }}
        aria-invalid={!!errors[key]}
        {...props}
      />
      {errors[key] ? <p className="text-xs text-destructive">{errors[key]}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );

  return (
    // modal={false}: el widget de Cloudinary abre su propio iframe y un modal bloquearía sus clics.
    <Dialog open modal={false} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" onInteractOutside={(e) => e.preventDefault()}>
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle>{isNew ? "Nueva tarjeta" : `Editar tarjeta de ${initial.name}`}</DialogTitle>
            <DialogDescription>Los datos se ven en la tarjeta y en el contacto que se guarda en el teléfono.</DialogDescription>
          </DialogHeader>

          <div className="mt-6 grid gap-6 sm:grid-cols-[200px_1fr]">
            <div className="space-y-1.5">
              <Label>Foto</Label>
              <ImageUpload
                value={card.photoUrl}
                disabled={isSaving}
                onChange={(url) => set("photoUrl", url)}
                onRemove={() => set("photoUrl", "")}
              />
              <p className="text-xs text-muted-foreground">Cuadrada, con la cara centrada. Si no hay, se muestran las iniciales.</p>
            </div>

            <div className="space-y-4">
              {field("name", "Nombre y apellido", { placeholder: "Karina López", autoComplete: "off" })}
              {field("slug", "Enlace", { placeholder: "karina" }, `${baseUrl}/${card.slug || "…"}`)}
              <div className="grid gap-4 sm:grid-cols-2">
                {field("roleEs", "Cargo (español)", { placeholder: "Asesora de viajes" })}
                {field("roleEn", "Cargo (inglés)", { placeholder: "Travel advisor" }, "Se muestra si el teléfono está en inglés")}
                <div className="space-y-1.5 sm:col-span-2">
                  <Label id="card-tagline-label">Texto bajo el cargo</Label>
                  <div role="radiogroup" aria-labelledby="card-tagline-label" className="grid gap-2 sm:grid-cols-2">
                    {([
                      ["agency", "Tour operadora y agencia de viajes en Perú"],
                      ["guide", "Guía oficial de turismo"],
                    ] as const).map(([value, text]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={card.tagline === value}
                        onClick={() => set("tagline", value)}
                        className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${card.tagline === value ? "border-brand-teal bg-brand-teal/10 font-medium text-brand-darkRed" : "border-input hover:bg-muted"}`}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <PhoneListField
                  id="card-phones"
                  label="Celulares"
                  placeholder="+51 913 406 888"
                  values={card.phones}
                  onChange={(v) => set("phones", v)}
                  error={errors.phones}
                  hint="El primero es el principal."
                />
                <PhoneListField
                  id="card-whatsapps"
                  label="WhatsApp"
                  placeholder="Igual que el celular"
                  values={card.whatsapps}
                  onChange={(v) => set("whatsapps", v)}
                  error={errors.whatsapps}
                  hint="Vacío: se usa el primer celular."
                />
              </div>
              <PhoneListField
                id="card-emails"
                label="Correos"
                placeholder="karina@likeinhouseperu.com"
                values={card.emails}
                onChange={(v) => set("emails", v)}
                error={errors.emails}
                kind="email"
              />
              <div className="flex items-center gap-2">
                <Switch id="card-active" checked={card.active} onCheckedChange={(v) => set("active", v)} />
                <Label htmlFor="card-active">Tarjeta activa</Label>
              </div>
            </div>
          </div>

          <DialogFooter className="mt-6">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isNew ? "Crear tarjeta" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Varios números: siempre hay al menos una casilla; "Agregar otro" suma hasta el máximo.
function PhoneListField({
  id,
  label,
  placeholder,
  values,
  onChange,
  error,
  hint,
  kind = "tel",
}: {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (values: string[]) => void;
  error?: string;
  hint?: string;
  /** "tel" para celulares y WhatsApp, "email" para correos. */
  kind?: "tel" | "email";
}) {
  const isEmail = kind === "email";
  const max = isEmail ? BUSINESS_CARD_EMAILS_MAX : BUSINESS_CARD_PHONES_MAX;
  const rows = values.length > 0 ? values : [""];
  const update = (i: number, value: string) => onChange(rows.map((v, j) => (j === i ? value : v)));
  const remove = (i: number) => onChange(rows.filter((_, j) => j !== i));

  return (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-0`}>{label}</Label>
      <div className="space-y-2">
        {rows.map((value, i) => (
          <div key={i} className="flex gap-2">
            <Input
              id={`${id}-${i}`}
              value={value}
              placeholder={i === 0 ? placeholder : isEmail ? "Otro correo" : "Otro número"}
              type={isEmail ? "email" : "text"}
              inputMode={isEmail ? "email" : "tel"}
              autoComplete="off"
              aria-label={i === 0 ? undefined : `${label} ${i + 1}`}
              aria-invalid={!!error}
              onChange={(e) => update(i, e.target.value)}
            />
            {(rows.length > 1 || value) && (
              <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ${label.toLowerCase()} ${i + 1}`} onClick={() => remove(i)}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {rows.length < max && rows[rows.length - 1]?.trim() && (
        <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={() => onChange([...rows, ""])}>
          <Plus className="mr-1 h-3.5 w-3.5" /> {isEmail ? "Agregar otro correo" : "Agregar otro número"}
        </Button>
      )}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
