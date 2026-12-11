"use client";

import { useActionState } from "react";
import { signUp, type AuthFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormMessage } from "@/components/ui/FormMessage";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    signUp,
    {},
  );

  if (state.success) return <FormMessage success={state.success} />;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormMessage error={state.error} />
      <Input
        label="Prénom"
        name="firstName"
        autoComplete="given-name"
        required
        defaultValue={state.values?.firstName}
      />
      <Input
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
      />
      <Input
        label="Mot de passe"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
      />
      <p className="-mt-2 text-xs text-text-muted">Au moins 8 caractères.</p>
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? "Création…" : "Créer mon compte"}
      </Button>
    </form>
  );
}
