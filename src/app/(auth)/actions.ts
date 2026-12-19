"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { AuthError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { THEME_COOKIE, parsePrefs, serializePrefs } from "@/lib/themes";
import { checkPassword } from "@/lib/password";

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

/** In development only, prints the full Supabase error to the terminal. */
function logAuthError(action: "signIn" | "signUp", error: AuthError) {
  if (process.env.NODE_ENV !== "development") return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const cause =
    error.cause instanceof Error
      ? `${error.cause.name}: ${error.cause.message}`
      : String(error.cause ?? "");

  // Plain string so it stays readable in the terminal *and* in
  // .next/dev/logs/next-development.log (which drops object fields).
  console.error(
    [
      `[auth:${action}] ${error.name}`,
      `  status:  ${error.status ?? "—"}`,
      `  code:    ${error.code ?? "—"}`,
      `  message: ${error.message}`,
      `  cause:   ${cause || "—"}`,
      // Config sanity check — never prints the values themselves.
      `  env:     url ${url ? (/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ? "OK" : "FORMAT INATTENDU (attendu https://<ref>.supabase.co, sans /rest/v1)") : "MANQUANTE"}, ` +
        `key ${key ? `présente (${key.length} car.${/\s|"/.test(key) ? ", contient espaces/guillemets !" : ""})` : "MANQUANTE"}`,
    ].join("\n"),
  );
}

/** Translates the most common Supabase Auth errors into French. */
function translateAuthError(error: AuthError): string {
  switch (error.code) {
    case "invalid_credentials":
      return "E-mail ou mot de passe incorrect.";
    case "email_not_confirmed":
      return "Confirme d'abord ton adresse e-mail grâce au lien reçu.";
    case "user_already_exists":
    case "email_exists":
      return "Un compte existe déjà avec cette adresse e-mail. Essaie de te connecter.";
    case "weak_password":
      return "Mot de passe trop faible : au moins 10 caractères, avec une minuscule, une majuscule et un chiffre.";
    case "over_email_send_rate_limit":
      return "Limite d'envoi d'e-mails atteinte. Réessaie dans environ une heure.";
    case "over_request_rate_limit":
      return "Trop de tentatives. Réessaie dans quelques minutes.";
    case "signup_disabled":
      return "Les inscriptions sont temporairement fermées.";
    case "unexpected_failure":
      // e.g. "Database error saving new user" (signup trigger failed)
      return "Erreur de base de données : ton compte n'a pas pu être créé. Réessaie plus tard.";
  }

  // Some errors come without a code: fall back on the message.
  if (/database error/i.test(error.message)) {
    return "Erreur de base de données : ton compte n'a pas pu être créé. Réessaie plus tard.";
  }
  if (/rate limit/i.test(error.message)) {
    return "Limite d'envoi d'e-mails atteinte. Réessaie dans environ une heure.";
  }
  return "Une erreur est survenue. Réessaie dans un instant.";
}

/**
 * New device: the theme saved in the profile becomes the cookie read by the
 * <head> script, so the first page after sign-in already has it (no flash).
 */
async function restoreThemeCookie(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!profile || !("theme" in profile)) return; // before the themes migration
  const prefs = parsePrefs(serializePrefs({
    theme: profile.theme,
    themeDark: profile.theme_dark,
    followSystem: profile.follow_system,
  }));
  (await cookies()).set(THEME_COOKIE, serializePrefs(prefs), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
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
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    logAuthError("signIn", error);
    return { error: translateAuthError(error), values: { email } };
  }

  await restoreThemeCookie(supabase, data.user.id);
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
  // New passwords only (sign-in does not check these rules: old accounts keep working).
  const { issues } = checkPassword(password, { email });
  if (issues.length) return { error: `Mot de passe à renforcer : ${issues.join(" ")}`, values };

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
    logAuthError("signUp", error);
    return { error: translateAuthError(error), values };
  }

  // With e-mail confirmation ON, Supabase does not return an error for an
  // already-registered address (anti-enumeration): it returns a user with
  // no identities instead.
  if (data.user && data.user.identities?.length === 0) {
    if (process.env.NODE_ENV === "development") {
      console.error("[auth:signUp] user already registered (empty identities)", { email });
    }
    return {
      error: "Un compte existe déjà avec cette adresse e-mail. Essaie de te connecter.",
      values,
    };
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
