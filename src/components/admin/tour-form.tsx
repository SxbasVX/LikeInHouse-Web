"use client";

import { useForm, useFieldArray } from "react-hook-form";
import { useEffect, useCallback, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { trpc } from "@/lib/trpc";
import { tourCreateSchema } from "@/lib/validators/tour";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, ChevronDown, Eye, Save, Star, Loader2, AlertCircle, Check, Baby } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ImageUpload } from "@/components/ui/image-upload";
import type { TourCreateInput } from "@/lib/validators/tour";
import { cn, parseItineraryDescription } from "@/lib/utils";
import { MAX_CATEGORIES_PER_TOUR, joinCategories, splitCategories } from "@/lib/tour-categories";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";

interface TourFormProps {
  initialData?: Partial<TourFormData>;
  onSubmit: (data: TourCreateInput) => void;
  onAutoSave?: (data: Partial<TourFormData>) => void;
  isLoading?: boolean;
}

interface TourFormData {
  nameEs: string;
  nameEn: string;
  slug: string;
  tourType: "BOOKABLE" | "INFORMATIONAL";
  bookingMode: "CALENDAR" | "DEPARTURES" | "BOTH";
  category: string;
  difficulty: "EASY" | "MODERATE" | "CHALLENGING";
  durationDays: number;
  durationNights: number;
  durationHours: number | null;
  destination: string;
  shortDescEs: string;
  shortDescEn: string;
  longDescEs: string;
  longDescEn: string;
  metaTitleEs: string;
  metaDescEs: string;
  metaTitleEn: string;
  metaDescEn: string;
  isFeatured: boolean;
  isFamily: boolean;
  minAge: number | null;
  recommendedAgeMin: number | null;
  recommendedAgeMax: number | null;
  itinerary: {
    dayNumber: number;
    titleEs: string;
    titleEn: string;
    descriptionEs: string;
    descriptionEn: string;
  }[];
  pricing: {
    tiers: {
      labelEs: string;
      labelEn: string;
      ageMin?: number | null;
      ageMax?: number | null;
      priceUsd: number;
      isDefault: boolean;
    }[];
    groupDiscountPercent?: number;
    groupMinPersons?: number;
  };
  includes: { textEs: string; textEn: string }[];
  excludes: { textEs: string; textEn: string }[];
  conditions: {
    type: "HEALTH" | "AGE" | "BEHAVIOR" | "GROUP_SIZE" | "PHYSICAL" | "GENERAL";
    textEs: string;
    textEn: string;
    isActive: boolean;
  }[];
  images: {
    cloudinaryId: string;
    url: string;
    altEs?: string;
    altEn?: string;
    isPrimary: boolean;
  }[];
  departures: { departureDate: string; maxCapacity: number }[];
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")   // Remove accents
    .replace(/[/\\|]/g, "-")           // Replace slashes with hyphens (e.g. 4D/3N → 4D-3N)
    .replace(/[^a-z0-9\s-]/g, "")     // Remove remaining special chars
    .replace(/\s+/g, "-")             // Spaces to hyphens
    .replace(/-+/g, "-")              // Deduplicate hyphens
    .trim();
}

export function TourForm({ initialData, onSubmit, onAutoSave, isLoading }: TourFormProps) {
  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm<TourFormData>({
    resolver: zodResolver(tourCreateSchema) as any,
    defaultValues: {
      nameEs: "",
      nameEn: "",
      slug: "",
      tourType: "BOOKABLE",
      bookingMode: "CALENDAR",
      category: "",
      difficulty: "EASY",
      durationDays: 1,
      durationNights: 0,
      durationHours: null,
      destination: "",
      shortDescEs: "",
      shortDescEn: "",
      longDescEs: "",
      longDescEn: "",
      metaTitleEs: "",
      metaDescEs: "",
      metaTitleEn: "",
      metaDescEn: "",
      isFeatured: false,
      isFamily: false,
      minAge: null,
      recommendedAgeMin: null,
      recommendedAgeMax: null,
      itinerary: [],
      pricing: {
        tiers: [
          { labelEs: "Adulto", labelEn: "Adult", priceUsd: 0, isDefault: true },
          { labelEs: "Niño", labelEn: "Child", priceUsd: 0, isDefault: false },
        ],
      },
      includes: [],
      excludes: [],
      conditions: [],
      images: [],
      departures: [],
      ...initialData,
    },
  });

  const [activeTab, setActiveTab] = useState("general");

  const itinerary = useFieldArray({ control, name: "itinerary" });
  const pricingTiers = useFieldArray({ control, name: "pricing.tiers" });
  const includes = useFieldArray({ control, name: "includes" });
  const excludes = useFieldArray({ control, name: "excludes" });
  const conditions = useFieldArray({ control, name: "conditions" });
  const images = useFieldArray({ control, name: "images" });
  const departures = useFieldArray({ control, name: "departures" });

  const nameEs = watch("nameEs");
  const tourType = watch("tourType");
  const isBookable = tourType === "BOOKABLE";
  const destination = watch("destination");
  const { data: destinationOptions = [], isSuccess: destinationsLoaded } = trpc.tour.destinations.useQuery();
  const destinationOutOfList = destinationsLoaded && !!destination && !destinationOptions.includes(destination);

  const { data: categoryData } = trpc.tour.categories.useQuery();
  const categoryOptions = categoryData?.categories ?? [];
  const selectedCategories = splitCategories(watch("category"));
  const categoriesOutOfList = categoryData ? selectedCategories.filter((c) => !categoryOptions.includes(c)) : [];
  const toggleCategory = (c: string) => {
    const next = selectedCategories.includes(c)
      ? selectedCategories.filter((x) => x !== c)
      : [...selectedCategories, c].slice(0, MAX_CATEGORIES_PER_TOUR);
    setValue("category", joinCategories(next, categoryOptions), { shouldDirty: true, shouldValidate: true });
  };

  const { toast } = useToast();
  const [showPreview, setShowPreview] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string>("");
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout>>();
  const [discardOpen, setDiscardOpen] = useState(false);

  // Avisar antes de cerrar/recargar la pestaña si hay cambios sin guardar
  // (no mientras se está enviando el formulario).
  useEffect(() => {
    if (!isDirty || isLoading) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, isLoading]);

  const handleCancel = () => {
    if (isDirty) setDiscardOpen(true);
    else window.history.back();
  };

  // Auto-slug
  const handleAutoSlug = () => {
    if (nameEs) setValue("slug", slugify(nameEs));
  };

  // Auto-save cada 30s cuando hay cambios (uses isDirty instead of serializing entire form)
  useEffect(() => {
    if (!onAutoSave || !isDirty || !initialData?.slug) return;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => {
      onAutoSave(getValues());
      setAutoSaveStatus("Borrador guardado");
      setTimeout(() => setAutoSaveStatus(""), 3000);
    }, 30000);
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    };
  }, [isDirty, onAutoSave, initialData?.slug, getValues]);

  const onFormSubmit = (data: any) => {
    const submitData: any = { ...data };
    if (data.tourType === "INFORMATIONAL") {
      // Informational tours keep only their "Adquiérelo desde" rates: no departures, no group discount.
      submitData.departures = [];
      // A $0 row is the form's empty placeholder, not a "desde" price.
      const tiers = (data.pricing?.tiers ?? []).filter((tier: { priceUsd: number }) => Number(tier.priceUsd) > 0);
      submitData.pricing = tiers.length ? { tiers } : initialData ? null : undefined;
    }
    onSubmit(submitData as TourCreateInput);
  };

  const onFormError = (formErrors: any) => {
    // Determine which tab contains the first error to switch to it
    const errKeys = Object.keys(formErrors);
    let targetTab = "general";

    if (errKeys.includes("images")) targetTab = "multimedia";
    else if (errKeys.includes("pricing") || errKeys.includes("departures")) targetTab = "precios";
    else if (errKeys.includes("itinerary") || errKeys.includes("includes") || errKeys.includes("excludes") || errKeys.includes("metaTitleEs") || errKeys.includes("metaTitleEn") || errKeys.includes("metaDescEs") || errKeys.includes("metaDescEn")) targetTab = "avanzado";

    setActiveTab(targetTab);

    toast({
      title: "Revisa el formulario",
      description: "Hemos encontrado errores o falta de información importante en rojo. Te hemos llevado a la pestaña con los errores.",
      variant: "destructive",
      duration: 5000,
    });
  };

  const handleManualSave = () => {
    if (onAutoSave && initialData?.slug) {
      onAutoSave(getValues());
      toast({ title: "Borrador guardado" });
    }
  };

  // Pestañas con errores: se marcan con ícono (no sólo color) para que se noten.
  const errorKeys = Object.keys(errors);
  const tabErrors = {
    general: errorKeys.some((k) => ["nameEs", "nameEn", "slug", "tourType", "category", "difficulty", "durationDays", "durationNights", "durationHours", "destination", "shortDescEs", "shortDescEn", "longDescEs", "longDescEn", "minAge", "recommendedAgeMin", "recommendedAgeMax"].includes(k)),
    multimedia: !!errors.images,
    precios: !!(errors.pricing || errors.departures),
    avanzado: errorKeys.some((k) => ["itinerary", "includes", "excludes", "metaTitleEs", "metaTitleEn", "metaDescEs", "metaDescEn"].includes(k)),
  };
  const tabErrorIcon = <AlertCircle className="ml-1.5 h-3.5 w-3.5 shrink-0" aria-label="Tiene errores" />;

  return (
    <form onSubmit={handleSubmit(onFormSubmit as any, onFormError)} className="space-y-6 max-w-5xl pb-24">
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="¿Descartar cambios?"
        description={
          <p>
            Tienes cambios sin guardar en este tour. Si sales ahora se perderán
            {initialData?.slug && onAutoSave ? " (salvo lo que ya se haya guardado como borrador)" : ""}.
          </p>
        }
        confirmLabel="Descartar cambios"
        cancelLabel="Seguir editando"
        destructive
        onConfirm={() => {
          setDiscardOpen(false);
          window.history.back();
        }}
      />
      {/* Barra superior con estado - STICKY para facil acceso */}
      <div className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background/95 backdrop-blur shadow-sm p-4">
        <div className="flex items-center gap-3">
          <Badge variant={isBookable ? "default" : "secondary"}>
            {isBookable ? "Comprable" : "Informativo"}
          </Badge>
          {autoSaveStatus && (
            <span className="text-xs text-muted-foreground">{autoSaveStatus}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={handleCancel}>
            Cancelar
          </Button>
          {initialData?.slug && onAutoSave && (
            <Button type="button" variant="outline" size="sm" onClick={handleManualSave}>
              <Save className="mr-2 h-4 w-4" /> Borrador
            </Button>
          )}
          <Button type="submit" disabled={isLoading} className="bg-primary hover:bg-primary/90">
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Guardando...
              </>
            ) : initialData ? (
              "Actualizar Tour"
            ) : (
              "Crear Tour"
            )}
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className={`w-full justify-start overflow-x-auto md:grid md:grid-cols-4 ${isBookable ? "mb-8" : "mb-2"}`}>
          <TabsTrigger value="general" className={tabErrors.general ? "text-red-600" : ""}>
            Información General{tabErrors.general && tabErrorIcon}
          </TabsTrigger>
          <TabsTrigger value="multimedia" className={tabErrors.multimedia ? "text-red-600" : ""}>
            Imágenes{tabErrors.multimedia && tabErrorIcon}
          </TabsTrigger>
          <TabsTrigger
            value="precios"
            className={tabErrors.precios ? "text-red-600" : ""}
          >
            {isBookable ? "Precios y Fechas" : "Precio «Desde»"}{tabErrors.precios && tabErrorIcon}
          </TabsTrigger>
          <TabsTrigger value="avanzado" className={tabErrors.avanzado ? "text-red-600" : ""}>
            Itinerario y Otros{tabErrors.avanzado && tabErrorIcon}
          </TabsTrigger>
        </TabsList>
        {!isBookable && (
          <p className="mb-6 text-xs text-muted-foreground">
            Tour informativo: sin reserva online. Si le pones tarifas, la web muestra la más baja como «Adquiérelo desde» con el botón de cotizar.
          </p>
        )}

        {/* ========================================================= */}
        {/* TSTA 1: GENERAL */}
        {/* ========================================================= */}
        <TabsContent value="general" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Configuración Base</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Tipo de Tour */}
                <div className="flex items-center justify-between rounded-lg border p-4 bg-muted/20">
                  <div>
                    <Label className="text-base font-medium">Tipo de Tour</Label>
                    <div className="text-sm text-muted-foreground mt-1 text-balance">
                      Si está marcado como <b>Comprable</b>, los usuarios verán botones de reserva y precios.
                      Si es <b>Informativo</b>, no se reserva online: se muestra «Adquiérelo desde» (si tiene tarifas) y el botón de cotizar. Úsalo para tours con muchas tarifas.
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">Informativo</span>
                    <Switch
                      aria-label="Tour comprable"
                      checked={isBookable}
                      onCheckedChange={(checked) =>
                        setValue("tourType", checked ? "BOOKABLE" : "INFORMATIONAL")
                      }
                    />
                    <span className="text-sm font-medium">Comprable</span>
                  </div>
                </div>

                {/* Modo de Reserva */}
                {isBookable && (
                  <div className="rounded-lg border p-4 bg-muted/20">
                    <Label className="text-base font-medium">Modo de Reserva</Label>
                    <div className="text-sm text-muted-foreground mt-1 mb-3">
                      <b>Calendario</b>: el viajero elige fecha libre. <b>Salidas fijas</b>: solo fechas predefinidas. <b>Ambos</b>: muestra las dos opciones.
                    </div>
                    <Select
                      value={watch("bookingMode")}
                      onValueChange={(val) => setValue("bookingMode", val as "CALENDAR" | "DEPARTURES" | "BOTH")}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CALENDAR">Calendario abierto</SelectItem>
                        <SelectItem value="DEPARTURES">Salidas fijas</SelectItem>
                        <SelectItem value="BOTH">Ambos</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {/* Destacado */}
                <div className="flex items-center justify-between rounded-lg border p-4 bg-brand-orange/10 border-brand-orange/20">
                  <div>
                    <Label className="text-base font-medium text-brand-orange flex items-center gap-1">
                      <Star className="h-4 w-4 fill-brand-orange text-brand-orange" />
                      Tour Destacado
                    </Label>
                    <div className="text-sm text-brand-orange/80 mt-1 text-balance">
                      Marca esta opción si quieres que este tour resalte en la página principal (Home).
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground mr-1">Normal</span>
                    <Switch
                      checked={watch("isFeatured")}
                      onCheckedChange={(checked) => setValue("isFeatured", checked)}
                    />
                    <span className="text-sm font-medium">Destacado</span>
                  </div>
                </div>

                {/* Web familiar: el tour aparece en familia.likeinhouseperu.com */}
                <div className="rounded-lg border p-4 bg-brand-beige/40 border-brand-teal/30 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label className="text-base font-medium text-brand-darkTeal flex items-center gap-1">
                        <Baby className="h-4 w-4" />
                        Familia
                      </Label>
                      <div className="text-sm text-muted-foreground mt-1 text-balance">
                        Los tours marcados aparecen sólo en la web familiar (familia.likeinhouseperu.com), no en la web general.
                      </div>
                    </div>
                    <Switch
                      aria-label="Mostrar en la web familiar"
                      checked={watch("isFamily")}
                      onCheckedChange={(checked) => setValue("isFamily", checked, { shouldDirty: true })}
                    />
                  </div>
                  {watch("isFamily") && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {([
                        ["minAge", "Edad mínima", "Ej. 3"],
                        ["recommendedAgeMin", "Edades ideales: desde", "Ej. 4"],
                        ["recommendedAgeMax", "Edades ideales: hasta", "Ej. 12"],
                      ] as const).map(([field, label, placeholder]) => (
                        <div key={field} className="space-y-2">
                          <Label htmlFor={`tour-${field}`} className={(errors as any)[field] ? "text-destructive" : ""}>{label}</Label>
                          <Input
                            id={`tour-${field}`}
                            type="number"
                            min={0}
                            max={17}
                            placeholder={placeholder}
                            {...register(field, { setValueAs: (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v)) })}
                            className={(errors as any)[field] ? "border-destructive" : ""}
                          />
                          {(errors as any)[field] && <p className="text-[11px] font-medium text-destructive">{(errors as any)[field].message}</p>}
                        </div>
                      ))}
                      <p className="sm:col-span-3 text-[11px] text-muted-foreground">
                        Se muestran en la ficha del tour como &quot;Ideal de 4 a 12 años&quot; o &quot;Desde 3 años&quot;. Déjalos vacíos si no aplica.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Nombre e ID */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className={errors.nameEs ? "text-destructive" : ""}>Nombre (Español) *</Label>
                  <Input
                    {...register("nameEs")}
                    onBlur={handleAutoSlug}
                    placeholder="Ej. Cusco Mágico 4D/3N"
                    className={errors.nameEs ? "border-destructive" : ""}
                  />
                  {errors.nameEs && <p className="text-[11px] font-medium text-destructive mt-1">{errors.nameEs.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label className={errors.nameEn ? "text-destructive" : ""}>Nombre (Inglés) *</Label>
                  <Input {...register("nameEn")} placeholder="Ej. Magical Cusco 4D/3N" className={errors.nameEn ? "border-destructive" : ""} />
                  {errors.nameEn && <p className="text-[11px] font-medium text-destructive mt-1">{errors.nameEn.message}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className={errors.slug ? "text-destructive" : ""}>Slug (Ruta Web) *</Label>
                  <div className="flex gap-2">
                    <Input {...register("slug")} placeholder="cusco-magico-4d-3n" className={errors.slug ? "border-destructive" : ""} />
                    <Button type="button" variant="outline" size="sm" onClick={handleAutoSlug}>
                      Auto
                    </Button>
                  </div>
                  {errors.slug ? (
                    <div className="text-[11px] font-medium text-destructive">{errors.slug.message}</div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">Identificador único para la URL (sin espacios).</div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className={errors.destination ? "text-destructive" : ""}>Destino Relacionado *</Label>
                  <Select
                    value={destination || undefined}
                    onValueChange={(v) => setValue("destination", v, { shouldDirty: true, shouldValidate: true })}
                  >
                    <SelectTrigger className={errors.destination || destinationOutOfList ? "border-destructive" : ""}>
                      <SelectValue placeholder="Elige una ciudad" />
                    </SelectTrigger>
                    <SelectContent>
                      {destinationOutOfList && (
                        <SelectItem value={destination}>{destination} (fuera de la lista)</SelectItem>
                      )}
                      {destinationOptions.map((d) => (
                        <SelectItem key={d} value={d}>{d}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.destination && <p className="text-[11px] font-medium text-destructive">{errors.destination.message}</p>}
                  {destinationOutOfList ? (
                    <p className="text-[11px] font-medium text-destructive">Este destino no está en la lista de ciudades. Elige una ciudad.</p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">¿Falta una ciudad? Agrégala en Tours &gt; Ciudades.</p>
                  )}
                </div>
              </div>

              {/* Categoría y Duración */}
              <Separator />
              <div className="space-y-2">
                <Label id="category-label" className={errors.category ? "text-destructive" : ""}>
                  Categorías * <span className="font-normal text-muted-foreground">(hasta {MAX_CATEGORIES_PER_TOUR})</span>
                </Label>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="category-label">
                  {[...categoryOptions, ...categoriesOutOfList].map((c) => {
                    const checked = selectedCategories.includes(c);
                    const outOfList = !categoryOptions.includes(c);
                    const blocked = !checked && selectedCategories.length >= MAX_CATEGORIES_PER_TOUR;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        disabled={blocked}
                        onClick={() => toggleCategory(c)}
                        title={outOfList ? "Fuera de la lista: quítala y elige una oficial" : blocked ? `Máximo ${MAX_CATEGORIES_PER_TOUR} categorías` : undefined}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                          checked && !outOfList && "border-brand-teal bg-brand-teal text-white",
                          checked && outOfList && "border-destructive bg-destructive/10 text-destructive",
                          !checked && "hover:bg-muted"
                        )}
                      >
                        {checked && (outOfList ? <AlertCircle className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />)}
                        {c}
                      </button>
                    );
                  })}
                </div>
                {errors.category && <p className="text-[11px] font-medium text-destructive">{errors.category.message}</p>}
                {categoriesOutOfList.length > 0 ? (
                  <p className="text-[11px] font-medium text-destructive">Hay categorías fuera de la lista (en rojo). Quítalas y elige de la lista.</p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">¿Falta una categoría? Agrégala en Tours &gt; Categorías.</p>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Dificultad</Label>
                  <Select
                    defaultValue={initialData?.difficulty || "EASY"}
                    onValueChange={(v) => setValue("difficulty", v as TourFormData["difficulty"])}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EASY">Fácil</SelectItem>
                      <SelectItem value="MODERATE">Moderada</SelectItem>
                      <SelectItem value="CHALLENGING">Desafiante</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className={errors.durationDays ? "text-destructive" : ""}>Días</Label>
                  <Input type="number" min={0} {...register("durationDays", { valueAsNumber: true })} className={errors.durationDays ? "border-destructive" : ""} />
                  {errors.durationDays && <p className="text-[11px] font-medium text-destructive">{errors.durationDays.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label className={errors.durationNights ? "text-destructive" : ""}>Noches</Label>
                  <Input type="number" min={0} {...register("durationNights", { valueAsNumber: true })} className={errors.durationNights ? "border-destructive" : ""} />
                  {errors.durationNights && <p className="text-[11px] font-medium text-destructive">{errors.durationNights.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label className={(errors as any).durationHours ? "text-destructive" : ""}>Horas</Label>
                  <Input type="number" min={0} max={23} {...register("durationHours", { valueAsNumber: true, setValueAs: (v: any) => v === "" || v === 0 ? null : Number(v) })} placeholder="Solo medio día" className={(errors as any).durationHours ? "border-destructive" : ""} />
                  {(errors as any).durationHours && <p className="text-[11px] font-medium text-destructive">{(errors as any).durationHours.message}</p>}
                  <p className="text-[10px] text-muted-foreground">Usa si el tour dura horas (ej: 4h)</p>
                </div>
              </div>

              {/* Descripciones Cortas */}
              <Separator />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className={errors.shortDescEs ? "text-destructive" : ""}>Descripción Corta (ES) *</Label>
                  <Textarea rows={3} {...register("shortDescEs")} placeholder="Máx 160 caracteres. Se muestra en el vistazo general del tour." className={errors.shortDescEs ? "border-destructive" : ""} />
                  {errors.shortDescEs && <p className="text-[11px] font-medium text-destructive">{errors.shortDescEs.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label className={errors.shortDescEn ? "text-destructive" : ""}>Descripción Corta (EN) *</Label>
                  <Textarea rows={3} {...register("shortDescEn")} className={errors.shortDescEn ? "border-destructive" : ""} />
                  {errors.shortDescEn && <p className="text-[11px] font-medium text-destructive">{errors.shortDescEn.message}</p>}
                </div>
              </div>

              {/* Descripciones Largas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className={errors.longDescEs ? "text-destructive" : ""}>Descripción Completa (ES) *</Label>
                  <Textarea rows={6} {...register("longDescEs")} placeholder="Detalles atractivos sobre lo que tratará la experiencia para convencer al cliente..." className={errors.longDescEs ? "border-destructive" : ""} />
                  {errors.longDescEs && <p className="text-[11px] font-medium text-destructive">{errors.longDescEs.message}</p>}
                </div>
                <div className="space-y-2">
                  <Label className={errors.longDescEn ? "text-destructive" : ""}>Descripción Completa (EN) *</Label>
                  <Textarea rows={6} {...register("longDescEn")} className={errors.longDescEn ? "border-destructive" : ""} />
                  {errors.longDescEn && <p className="text-[11px] font-medium text-destructive">{errors.longDescEn.message}</p>}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========================================================= */}
        {/* TSTA 2: MULTIMEDIA */}
        {/* ========================================================= */}
        <TabsContent value="multimedia">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Galería de Imágenes</CardTitle>
                <div className="text-sm text-muted-foreground mt-1">
                  Agrega fotografías que muestren lo mejor del tour. La primera en la lista será la portada del tour.
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  images.append({ cloudinaryId: "", url: "", altEs: "", altEn: "", isPrimary: images.fields.length === 0 })
                }
                disabled={images.fields.length >= 10}
              >
                <Plus className="mr-2 h-4 w-4" />
                Agregar ({images.fields.length}/10)
              </Button>
            </CardHeader>
            <CardContent>
              {images.fields.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-12 text-muted-foreground bg-muted/10">
                  <div className="mb-4">Aún no hay imágenes. Este tour se verá incompleto frente a los usuarios.</div>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => images.append({ cloudinaryId: "", url: "", altEs: "", altEn: "", isPrimary: true })}
                  >
                    <Plus className="mr-2 h-4 w-4" /> Subir primera imagen
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {images.fields.map((field, index) => (
                    <div key={field.id} className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 space-y-3 relative group">
                      <ImageUpload
                        value={watch(`images.${index}.url`)}
                        onChange={(url, publicId) => {
                          setValue(`images.${index}.url`, url);
                          setValue(`images.${index}.cloudinaryId`, publicId);
                        }}
                        onRemove={() => {
                          setValue(`images.${index}.url`, "");
                          setValue(`images.${index}.cloudinaryId`, "");
                        }}
                      />
                      <div className="flex items-center justify-between pt-2">
                        <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                          <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-primary" {...register(`images.${index}.isPrimary`)} />
                          Imagen Principal
                        </label>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" onClick={() => images.remove(index)} aria-label={`Quitar imagen ${index + 1}`} title="Quitar imagen">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========================================================= */}
        {/* TSTA 3: PRECIOS */}
        {/* ========================================================= */}
        <TabsContent value="precios">
            <Card>
              <CardHeader>
                <CardTitle>{isBookable ? "Tarifas y Disponibilidad" : "Precio «Adquiérelo desde»"}</CardTitle>
                <div className="text-sm text-muted-foreground">{isBookable
                  ? "Configura los precios de venta y las fechas en las que los clientes podrán reservar este paquete."
                  : "Opcional. La web muestra la tarifa más baja como «Adquiérelo desde S/ X por persona» y el botón de cotizar. Déjalo vacío para mostrar «Contáctanos»."}</div>
              </CardHeader>
              <CardContent className="space-y-6">
                  {/* Tarifas por categoría de pasajero */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-base font-semibold">Tarifas por Categoría</Label>
                      <p className="text-sm text-muted-foreground">Define las categorías de pasajero y sus precios. Marca una como "Principal" para mostrar en listados.</p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => pricingTiers.append({ labelEs: "", labelEn: "", priceUsd: 0, isDefault: false, ageMin: null, ageMax: null })}
                    >
                      <Plus className="mr-2 h-4 w-4" /> Agregar Tarifa
                    </Button>
                  </div>
                  {(errors.pricing as any)?.tiers?.message && (
                    <p className="text-[11px] font-medium text-destructive">{(errors.pricing as any).tiers.message}</p>
                  )}
                  {pricingTiers.fields.length === 0 ? (
                    <div className="rounded border border-dashed p-6 text-center text-muted-foreground bg-muted/10">
                      Sin tarifas configuradas. Agrega al menos una categoría (ej: Adulto).
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pricingTiers.fields.map((field, index) => (
                        <div key={field.id} className="grid grid-cols-[1fr_1fr_80px_80px_100px_auto_auto] items-end gap-2 p-3 border rounded-lg bg-muted/20">
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Etiqueta ES *</Label>
                            <Input {...register(`pricing.tiers.${index}.labelEs`)} placeholder="Adulto, Niño (3-11)..." className="text-sm" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Etiqueta EN *</Label>
                            <Input {...register(`pricing.tiers.${index}.labelEn`)} placeholder="Adult, Child (3-11)..." className="text-sm" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Edad Min</Label>
                            <Input type="number" min={0} {...register(`pricing.tiers.${index}.ageMin`, { valueAsNumber: true, setValueAs: (v: any) => v === "" ? null : Number(v) })} placeholder="—" className="text-sm" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">Edad Max</Label>
                            <Input type="number" min={0} {...register(`pricing.tiers.${index}.ageMax`, { valueAsNumber: true, setValueAs: (v: any) => v === "" ? null : Number(v) })} placeholder="—" className="text-sm" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs font-semibold">USD ($) *</Label>
                            <Input type="number" step="0.01" min={0} {...register(`pricing.tiers.${index}.priceUsd`, { valueAsNumber: true })} className="text-sm font-semibold" />
                          </div>
                          <div className="flex items-center gap-1.5 pb-0.5">
                            <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-primary" {...register(`pricing.tiers.${index}.isDefault`)} />
                            <Label className="text-xs whitespace-nowrap">Principal</Label>
                          </div>
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive" onClick={() => pricingTiers.remove(index)} aria-label={`Quitar tarifa ${index + 1}`} title="Quitar tarifa">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {isBookable && <>
                {/* Descuento Grupal */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Descuento Grupal Automático (%)</Label>
                    <Input type="number" step="0.01" min={0} max={100} {...register("pricing.groupDiscountPercent", { valueAsNumber: true })} placeholder="Ej: 10" />
                    <div className="text-xs text-muted-foreground mt-1">Si el grupo tiene suficientes personas, se aplica este %.</div>
                  </div>
                  <div className="space-y-2">
                    <Label>Mín. Personas para Descuento</Label>
                    <Input type="number" min={1} {...register("pricing.groupMinPersons", { valueAsNumber: true })} placeholder="Ej: 4" />
                  </div>
                </div>

                <Separator />

                {/* Fechas de Salida */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <Label className="text-base font-semibold">Fechas Programadas</Label>
                      <div className="text-sm text-muted-foreground">Establece en qué fechas hay espacios disponibles para ventas directas online.</div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => departures.append({ departureDate: "", maxCapacity: 16 })}
                    >
                      <Plus className="mr-2 h-4 w-4" /> Agregar Fecha
                    </Button>
                  </div>
                  {departures.fields.length === 0 ? (
                    <div className="rounded border border-dashed p-6 text-center text-muted-foreground bg-muted/10">
                      Sin fechas programadas al momento. Útil si las ventas son variables o privadas.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {departures.fields.map((field, index) => (
                        <div key={field.id} className="flex items-end gap-3 p-3 border rounded-lg bg-card">
                          <div className="flex-1 space-y-1">
                            <Label className={`text-xs font-semibold ${errors.departures?.[index]?.departureDate ? "text-destructive" : ""}`}>Día de Salida</Label>
                            <Input type="date" {...register(`departures.${index}.departureDate`)} className={errors.departures?.[index]?.departureDate ? "border-destructive" : ""} />
                          </div>
                          <div className="w-32 space-y-1">
                            <Label className={`text-xs font-semibold ${errors.departures?.[index]?.maxCapacity ? "text-destructive" : ""}`}>Lugares Topes</Label>
                            <Input type="number" min={1} {...register(`departures.${index}.maxCapacity`, { valueAsNumber: true })} className={errors.departures?.[index]?.maxCapacity ? "border-destructive" : ""} />
                          </div>
                          <Button type="button" variant="outline" size="icon" onClick={() => departures.remove(index)} className="hover:bg-destructive hover:text-white transition-colors" aria-label={`Quitar fecha de salida ${index + 1}`} title="Quitar fecha">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                </>}
              </CardContent>
            </Card>
        </TabsContent>

        {/* ========================================================= */}
        {/* TSTA 4: ITINERARIO Y OTROS */}
        {/* ========================================================= */}
        <TabsContent value="avanzado" className="space-y-6">
          {/* Itinerario */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Itinerario Detallado</CardTitle>
                <div className="text-sm text-muted-foreground">El paso a paso de lo que los viajeros disfrutarán, día por día.</div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  itinerary.append({
                    dayNumber: itinerary.fields.length + 1,
                    titleEs: "",
                    titleEn: "",
                    descriptionEs: "",
                    descriptionEn: "",
                  })
                }
              >
                <Plus className="mr-2 h-4 w-4" /> Agregar Día
              </Button>
            </CardHeader>
            <CardContent>
              {itinerary.fields.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground border border-dashed rounded-lg bg-muted/10">
                  Aún no has agregado detalles del itinerario. ¡Anímate a guiar a los posibles compradores!
                </div>
              ) : (
                <div className="space-y-4">
                  {itinerary.fields.map((field, index) => (
                    <div key={field.id} className="rounded-xl border p-4 space-y-4 bg-card shadow-sm relative group">
                      <div className="flex items-center justify-between border-b pb-2">
                        <span className="text-md font-bold tracking-tight text-primary">DÍA {index + 1}</span>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive opacity-50 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity" onClick={() => itinerary.remove(index)} aria-label={`Quitar día ${index + 1}`} title="Quitar día">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <input type="hidden" {...register(`itinerary.${index}.dayNumber`)} value={index + 1} />
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Input placeholder="Título (ES) ej. Llegada Mágica..." {...register(`itinerary.${index}.titleEs`)} className={`font-medium ${errors.itinerary?.[index]?.titleEs ? "border-destructive" : ""}`} />
                        <Input placeholder="Título (EN) ej. Magical Arrival..." {...register(`itinerary.${index}.titleEn`)} className={`font-medium ${errors.itinerary?.[index]?.titleEn ? "border-destructive" : ""}`} />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Textarea rows={5} placeholder="Describe las actividades en español... Puedes separar los puntos con una línea en blanco." {...register(`itinerary.${index}.descriptionEs`)} className={`whitespace-pre-wrap ${errors.itinerary?.[index]?.descriptionEs ? "border-destructive" : ""}`} />
                        <Textarea rows={5} placeholder="Describe las actividades en inglés... Puedes separar los puntos con una línea en blanco." {...register(`itinerary.${index}.descriptionEn`)} className={`whitespace-pre-wrap ${errors.itinerary?.[index]?.descriptionEn ? "border-destructive" : ""}`} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Incluye / No Incluye */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader className="pb-3 border-b mb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-brand-darkTeal flex flex-col gap-1">
                    <span>✅ Lo que Incluye</span>
                  </CardTitle>
                  <Button type="button" variant="outline" size="icon" className="h-8 w-8" onClick={() => includes.append({ textEs: "", textEn: "" })} aria-label="Agregar elemento incluido" title="Agregar">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {includes.fields.length === 0 && <div className="text-sm text-muted-foreground">Nada listado.</div>}
                  {includes.fields.map((field, index) => (
                    <div key={field.id} className="flex gap-2 p-2 border rounded-lg bg-brand-teal/5">
                      <div className="flex-1 space-y-2">
                        <Input placeholder="ES: Almuerzo bufet" {...register(`includes.${index}.textEs`)} className={`h-8 ${errors.includes?.[index]?.textEs ? "border-destructive" : ""}`} />
                        <Input placeholder="EN: Buffet lunch" {...register(`includes.${index}.textEn`)} className={`h-8 ${errors.includes?.[index]?.textEn ? "border-destructive" : ""}`} />
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="self-center hover:text-red-600 h-8 w-8" onClick={() => includes.remove(index)} aria-label={`Quitar elemento incluido ${index + 1}`} title="Quitar">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 border-b mb-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-brand-orange flex flex-col gap-1">
                    <span>❌ Lo que No Incluye</span>
                  </CardTitle>
                  <Button type="button" variant="outline" size="icon" className="h-8 w-8" onClick={() => excludes.append({ textEs: "", textEn: "" })} aria-label="Agregar elemento no incluido" title="Agregar">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {excludes.fields.length === 0 && <div className="text-sm text-muted-foreground">Nada listado.</div>}
                  {excludes.fields.map((field, index) => (
                    <div key={field.id} className="flex gap-2 p-2 border rounded-lg bg-brand-orange/5">
                      <div className="flex-1 space-y-2">
                        <Input placeholder="ES: Vuelos internacionales" {...register(`excludes.${index}.textEs`)} className={`h-8 ${errors.excludes?.[index]?.textEs ? "border-destructive" : ""}`} />
                        <Input placeholder="EN: International flights" {...register(`excludes.${index}.textEn`)} className={`h-8 ${errors.excludes?.[index]?.textEn ? "border-destructive" : ""}`} />
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="self-center hover:text-red-600 h-8 w-8" onClick={() => excludes.remove(index)} aria-label={`Quitar elemento no incluido ${index + 1}`} title="Quitar">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Condiciones del Tour */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>⚠️ Condiciones del Tour</CardTitle>
                <div className="text-sm text-muted-foreground mt-1">
                  Restricciones de salud, edad, comportamiento o grupo mínimo que los viajeros deben conocer antes de reservar.
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => conditions.append({ type: "GENERAL", textEs: "", textEn: "", isActive: true })}
              >
                <Plus className="mr-2 h-4 w-4" /> Agregar Condición
              </Button>
            </CardHeader>
            <CardContent>
              {conditions.fields.length === 0 ? (
                <div className="p-6 text-center text-muted-foreground border border-dashed rounded-lg bg-muted/10">
                  Sin condiciones registradas. Agrégalas si el tour requiere condiciones especiales de salud, edad, comportamiento o grupo mínimo.
                </div>
              ) : (
                <div className="space-y-3">
                  {conditions.fields.map((field, index) => (
                    <div key={field.id} className="rounded-xl border p-4 space-y-3 bg-amber-50/40 border-amber-200 relative group">
                      <div className="flex items-center justify-between">
                        <select
                          aria-label={`Tipo de condición ${index + 1}`}
                          {...register(`conditions.${index}.type`)}
                          className="text-xs font-semibold border rounded-md px-2 py-1 bg-white focus:ring-1 focus:ring-brand-orange outline-none"
                        >
                          <option value="HEALTH">❤️ Salud</option>
                          <option value="AGE">👶 Edad</option>
                          <option value="BEHAVIOR">🤫 Comportamiento</option>
                          <option value="GROUP_SIZE">👥 Grupo mínimo</option>
                          <option value="PHYSICAL">💪 Condición física</option>
                          <option value="GENERAL">ℹ️ General</option>
                        </select>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive opacity-50 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                          onClick={() => conditions.remove(index)}
                          aria-label={`Quitar condición ${index + 1}`}
                          title="Quitar condición"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <Textarea
                          rows={2}
                          placeholder="ES: No se recomienda a personas con hipertensión arterial"
                          {...register(`conditions.${index}.textEs`)}
                          className="text-sm"
                        />
                        <Textarea
                          rows={2}
                          placeholder="EN: Not recommended for people with arterial hypertension"
                          {...register(`conditions.${index}.textEn`)}
                          className="text-sm"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* SEO */}
          <Card>
            <CardHeader>
              <CardTitle>Configuración SEO (Adicional)</CardTitle>
              <div className="text-sm text-muted-foreground">Mejora el posicionamiento del tour en los buscadores (Google).</div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Meta Título (ES)</Label>
                  <Input {...register("metaTitleEs")} placeholder="Reserva Cusco Mágico 2024 - Mejor Precio" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Meta Título (EN)</Label>
                  <Input {...register("metaTitleEn")} placeholder="Book Magical Cusco - Best Price" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Meta Descripción (ES)</Label>
                  <Textarea rows={2} {...register("metaDescEs")} placeholder="Conoce las maravillas de..." />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Meta Descripción (EN)</Label>
                  <Textarea rows={2} {...register("metaDescEn")} />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Preview Modal */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Vista Previa del Tour</DialogTitle>
          </DialogHeader>
          <TourPreview data={getValues()} />
        </DialogContent>
      </Dialog>
    </form>
  );
}

function TourPreview({ data }: { data: TourFormData }) {
  const primaryImage = data.images.find((img) => img.isPrimary) || data.images[0];

  return (
    <div className="space-y-4">
      {primaryImage?.url && (
        <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-muted">
          <img src={primaryImage.url} alt={data.nameEs} className="object-cover w-full h-full" />
        </div>
      )}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <Badge variant={data.tourType === "BOOKABLE" ? "default" : "secondary"}>
            {data.tourType === "BOOKABLE" ? "Comprable" : "Informativo"}
          </Badge>
          <Badge variant="outline">{data.category || "Sin categoría"}</Badge>
          <Badge variant="outline">{data.destination || "Sin destino"}</Badge>
        </div>
        <h2 className="text-xl font-bold">{data.nameEs || "Sin nombre"}</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {data.durationDays > 0 ? `${data.durationDays} días / ${data.durationNights} noches` : `${data.durationHours || 0} horas`}
        </p>
      </div>
      <p className="text-sm">{data.shortDescEs || "Sin descripción corta"}</p>
      {data.tourType === "BOOKABLE" && data.pricing?.tiers?.length > 0 && (
        <div className="rounded-lg bg-primary/10 p-3 space-y-1">
          {data.pricing.tiers.map((tier, i) => (
            <div key={i} className="flex justify-between text-sm">
              <span className="text-muted-foreground">{tier.labelEs}{tier.ageMin != null || tier.ageMax != null ? ` (${tier.ageMin ?? 0}-${tier.ageMax ?? "+"})` : ""}</span>
              <span className={`font-bold ${tier.isDefault ? "text-primary" : ""}`}>$ {tier.priceUsd}</span>
            </div>
          ))}
        </div>
      )}
      {data.longDescEs && (
        <div>
          <h3 className="font-semibold mb-1">Descripción</h3>
          <p className="text-sm whitespace-pre-wrap">{data.longDescEs}</p>
        </div>
      )}
      {data.itinerary.length > 0 && (
        <div>
          <h3 className="font-semibold mb-2">Itinerario</h3>
          {data.itinerary.map((day, i) => (
            <div key={i} className="mb-2 rounded border p-2">
              <p className="text-sm font-medium">Día {i + 1}: {day.titleEs}</p>
              <div className="mt-2 space-y-2 text-xs text-muted-foreground">
                {parseItineraryDescription(day.descriptionEs).map((block, blockIndex) =>
                  block.type === "heading" ? (
                    <p key={blockIndex} className="font-semibold text-foreground">{block.text}</p>
                  ) : (
                    <p key={blockIndex} className="whitespace-pre-line">{block.text}</p>
                  )
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {data.images.length > 1 && (
        <div>
          <h3 className="font-semibold mb-2">Galería ({data.images.length} imágenes)</h3>
          <div className="grid grid-cols-4 gap-2">
            {data.images.filter(img => img.url).map((img, i) => (
              <img key={i} src={img.url} alt="" className="rounded aspect-square object-cover" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
