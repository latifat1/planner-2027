import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getRemindersData } from "@/lib/reminders";
import { buttonClasses } from "@/components/ui/Button";
import { ArrowLeftIcon } from "@/components/icons";
import { RemindersView } from "./_components/RemindersView";

export const metadata: Metadata = { title: "Rappels" };

async function RemindersLoader({ searchParams }: { searchParams: PageProps<"/rappels">["searchParams"] }) {
  await connection(); // Date + Supabase + searchParams (CLAUDE.md rule)
  const [data, params] = await Promise.all([getRemindersData(), searchParams]);
  return <RemindersView data={data} openNew={params.nouveau === "1"} />;
}

function RemindersSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6">
      <div className="flex flex-col gap-4 lg:order-2">
        <div className="h-40 animate-pulse rounded-card bg-surface-muted" />
        <div className="h-72 animate-pulse rounded-card bg-surface-muted" />
      </div>
      <div className="flex flex-col gap-2.5 lg:order-1">
        <div className="h-11 animate-pulse rounded-field bg-border" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-[92px] animate-pulse rounded-card bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}

export default function RemindersPage({ searchParams }: PageProps<"/rappels">) {
  return (
    <main className="flex flex-col gap-6 pb-8">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] text-text-muted uppercase">Pour ne rien oublier</p>
          <h1 className="mt-1 text-4xl font-semibold text-text sm:text-5xl">Mes rappels</h1>
        </div>
        <Link href="/accueil" className={buttonClasses("secondary", "shrink-0")}>
          <ArrowLeftIcon width={16} height={16} /> Accueil
        </Link>
      </header>
      <Suspense fallback={<RemindersSkeleton />}>
        <RemindersLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
