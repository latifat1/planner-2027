import Link from "next/link";
import type { ReactNode } from "react";

type HomeCardProps = {
  title: string;
  aside?: ReactNode;
  dark?: boolean;
  children: ReactNode;
};

/** Shared shell of the three desktop cards (Ma semaine, Objectifs, Rappels). */
export function HomeCard({ title, aside, dark = false, children }: HomeCardProps) {
  return (
    <section
      aria-label={title}
      className={`flex min-h-0 flex-col overflow-hidden rounded-card p-6 xl:p-7 short:p-5 ${
        dark ? "bg-inverse text-inverse-text" : "border border-border bg-surface text-text"
      }`}
    >
      <div className="flex shrink-0 items-baseline justify-between gap-3">
        <h2 className="text-xl font-semibold xl:text-2xl">{title}</h2>
        {aside && (
          <span className={`text-xs ${dark ? "text-inverse-text/70" : "text-text-muted"}`}>{aside}</span>
        )}
      </div>
      <div className="mt-4 flex min-h-0 flex-1 flex-col short:mt-3">{children}</div>
    </section>
  );
}

type EmptyStateProps = {
  text: string;
  cta: string;
  href: string;
  dark?: boolean;
};

export function EmptyState({ text, cta, href, dark = false }: EmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-start justify-center gap-2">
      <p className={`text-sm ${dark ? "text-inverse-text/70" : "text-text-muted"}`}>{text}</p>
      <Link
        href={href}
        className={`text-sm font-medium underline underline-offset-4 ${
          dark ? "text-inverse-text" : "text-accent-text"
        }`}
      >
        {cta} →
      </Link>
    </div>
  );
}

/** Hides list items beyond `visibleOnShort` on short screens. */
export const shortHide = (index: number, visibleOnShort: number) =>
  index >= visibleOnShort ? "short:hidden" : "";
