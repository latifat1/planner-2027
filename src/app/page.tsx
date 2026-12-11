import Link from "next/link";
import { buttonClasses } from "@/components/ui/Button";

export default function LandingPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 px-4 py-16 text-center">
      <p className="rounded-full bg-surface-muted px-4 py-1 text-sm font-medium text-accent-text">
        Ton année, ta vision
      </p>
      <h1 className="text-5xl leading-tight text-text sm:text-6xl">
        Planner <span className="text-accent">2027</span>
      </h1>
      <p className="max-w-xl text-lg text-text-muted">
        Vision board, calendrier, to-do listes et rappels qui insistent quand il le faut :
        tout ce qu&apos;il faut pour transformer tes intentions en actions.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/inscription" className={buttonClasses("primary", "px-6 py-3 text-base")}>
          Créer mon compte
        </Link>
        <Link href="/connexion" className={buttonClasses("secondary", "px-6 py-3 text-base")}>
          Se connecter
        </Link>
      </div>
    </main>
  );
}
