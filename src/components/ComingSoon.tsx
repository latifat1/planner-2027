import Link from "next/link";
import { ArrowLeftIcon } from "@/components/icons";

type ComingSoonProps = {
  title: string;
  description: string;
};

export function ComingSoon({ title, description }: ComingSoonProps) {
  return (
    <main className="flex w-full max-w-3xl flex-1 flex-col">
      <Link
        href="/accueil"
        className="mb-6 inline-flex w-fit items-center gap-2 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeftIcon /> Accueil
      </Link>
      <section className="rounded-card border border-border bg-surface p-8 sm:p-10">
        <p className="text-xs font-medium tracking-[0.2em] text-accent-text uppercase">
          Bientôt disponible
        </p>
        <h1 className="mt-3 text-4xl font-semibold text-text sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-prose text-text-muted">{description}</p>
      </section>
    </main>
  );
}
