"use client";

import { useActionState } from "react";
import { signIn, type AuthFormState } from "../actions";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordField } from "@/components/ui/PasswordField";
import { FormMessage } from "@/components/ui/FormMessage";

type SignInFormProps = {
  next?: string;
  initialError?: string;
};

export function SignInForm({ next, initialError }: SignInFormProps) {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    signIn,
    { error: initialError },
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormMessage error={state.error} />
      {next && <input type="hidden" name="next" value={next} />}
      <Input
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
      />
      {/* Show / hide only: no strength rules at sign-in (old passwords keep working). */}
      <PasswordField label="Mot de passe" name="password" autoComplete="current-password" required />
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  );
}
