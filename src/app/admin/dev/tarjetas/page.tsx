import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/server/lib/auth";
import { db } from "@/server/lib/db";
import { canManageBusinessCards } from "@/lib/business-cards";
import { BusinessCardsPanel } from "@/components/admin/business-cards-panel";

// Tarjetas de presentación para la cuenta de desarrollo, que no entra al panel general.
export default async function DevBusinessCardsPage() {
  const session = await auth();
  if (!session?.user) redirect("/admin/login");
  const user = await db.user.findUnique({ where: { id: session.user.id }, select: { email: true, isActive: true } });
  if (!user?.isActive || !canManageBusinessCards(user.email)) redirect("/admin");

  return (
    <div className="min-h-screen bg-[hsl(26,44%,97%)]">
      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
        <Link href="/admin/dev/catalog-import" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Importador de catálogos
        </Link>
        <BusinessCardsPanel />
      </div>
    </div>
  );
}
