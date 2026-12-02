import Link from "next/link";
import type { ReactNode } from "react";

type AuthCardProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-8 block text-center font-display text-2xl text-ink"
        >
          Planner <span className="text-clay">2027</span>
        </Link>
        <div className="rounded-card border border-line bg-white p-8 shadow-sm">
          <h1 className="text-3xl text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-stone">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <p className="mt-6 text-center text-sm text-stone">{footer}</p>}
      </div>
    </main>
  );
}
