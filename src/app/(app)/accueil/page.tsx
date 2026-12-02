import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Accueil" };

async function Greeting() {
  // Exclude from prerendering: supabase.auth.getClaims() reads Date.now()
  // internally to check token expiry, which Cache Components flags.
  await connection();

  const supabase = await createClient();

  // The proxy already guards this route; this is defense in depth.
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) redirect("/connexion");

  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name")
    .eq("id", userId)
    .maybeSingle();

  const name = profile?.first_name;
  return <h1 className="text-4xl text-ink sm:text-5xl">Bonjour{name ? ` ${name}` : ""} 👋</h1>;
}

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12">
      <header className="flex items-center justify-between">
        <span className="font-display text-xl">
          Planner <span className="text-clay">2027</span>
        </span>
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            Se déconnecter
          </Button>
        </form>
      </header>

      <section className="rounded-card border border-line bg-sand p-8">
        <Suspense fallback={<div className="h-12 w-64 animate-pulse rounded-field bg-line" />}>
          <Greeting />
        </Suspense>
        <p className="mt-3 text-stone">
          Ton vision board, ton calendrier et tes rappels arrivent bientôt ici.
        </p>
      </section>
    </main>
  );
}
