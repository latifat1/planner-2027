import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/ui/AuthCard";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Connexion" };

const ERRORS: Record<string, string> = {
  confirmation: "Le lien de confirmation est invalide ou a expiré.",
};

// searchParams is a runtime API → read it inside a Suspense boundary.
async function SignInFormWithParams({
  searchParams,
}: {
  searchParams: PageProps<"/connexion">["searchParams"];
}) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const errorKey = typeof params.erreur === "string" ? params.erreur : "";
  return <SignInForm next={next} initialError={ERRORS[errorKey]} />;
}

export default function SignInPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <AuthCard
      title="Bon retour"
      subtitle="Connecte-toi pour retrouver ton planner."
      footer={
        <>
          Pas encore de compte ?{" "}
          <Link href="/inscription" className="font-medium text-accent-text hover:underline">
            Créer un compte
          </Link>
        </>
      }
    >
      <Suspense fallback={<SignInForm />}>
        <SignInFormWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
