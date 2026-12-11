import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/ui/AuthCard";
import { SignUpForm } from "./SignUpForm";

export const metadata: Metadata = { title: "Inscription" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Bienvenue"
      subtitle="Crée ton compte et commence à planifier ton année 2027."
      footer={
        <>
          Déjà un compte ?{" "}
          <Link href="/connexion" className="font-medium text-accent-text hover:underline">
            Se connecter
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
