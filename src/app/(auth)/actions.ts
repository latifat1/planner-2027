"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error?: string;
  success?: string;
  /** Echoed back so the form keeps its values after an error. */
  values?: { firstName?: string; email?: string };
};

/** Only allow same-site relative redirects (prevents open redirects). */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/accueil";
}

/** Translates the most common Supabase Auth errors into French. */
function translateAuthError(code: string | undefined, message: string): string {
  switch (code) {
    case "invalid_credentials":
      return "E-mail ou mot de passe incorrect.";
    case "email_not_confirmed":
      return "Confirme d'abord ton adresse e-mail grâce au lien reçu.";
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cette adresse e-mail.";
    case "weak_password":
      return "Mot de passe trop faible : au moins 8 caractères.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Trop de tentatives. Réessaie dans quelques minutes.";
    case "signup_disabled":
      return "Les inscriptions sont temporairement fermées.";
    default:
      console.error("[auth]", code, message);
      return "Une erreur est survenue. Réessaie dans un instant.";
  }
}

export async function signIn(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Renseigne ton e-mail et ton mot de passe.", values: { email } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: translateAuthError(error.code, error.message), values: { email } };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signUp(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const firstName = String(formData.get("firstName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const values = { firstName, email };

  if (!firstName) return { error: "Indique ton prénom.", values };
  if (!email) return { error: "Indique ton adresse e-mail.", values };
  if (password.length < 8) {
    return { error: "Le mot de passe doit contenir au moins 8 caractères.", values };
  }

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { first_name: firstName }, // read by the handle_new_user trigger
      emailRedirectTo: `${origin}/auth/confirmation`,
    },
  });

  if (error) {
    return { error: translateAuthError(error.code, error.message), values };
  }

  // Email confirmation disabled → user is signed in immediately.
  if (data.session) redirect("/accueil");

  return {
    success: `Presque fini ! Un lien de confirmation a été envoyé à ${email}.`,
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/connexion");
}
