"use client";

import { useActionState, useState } from "react";
import { signUp, type AuthFormState } from "../actions";
import { checkPassword } from "@/lib/password";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordField } from "@/components/ui/PasswordField";
import { FormMessage } from "@/components/ui/FormMessage";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    signUp,
    {},
  );
  const [email, setEmail] = useState(state.values?.email ?? "");
  const [password, setPassword] = useState("");
  const [clientError, setClientError] = useState<string>();

  if (state.success) return <FormMessage success={state.success} />;

  /** Same rules as the server: a weak password is not even sent. */
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    const { issues } = checkPassword(password, { email });
    if (!issues.length) return setClientError(undefined);
    e.preventDefault();
    setClientError(`Mot de passe à renforcer : ${issues.join(" ")}`);
    e.currentTarget.querySelector<HTMLInputElement>('input[name="password"]')?.focus();
  }

  return (
    <form action={formAction} onSubmit={onSubmit} className="flex flex-col gap-4">
      <FormMessage error={clientError ?? state.error} />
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
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <PasswordField
        label="Mot de passe"
        name="password"
        autoComplete="new-password"
        required
        withStrength
        email={email}
        value={password}
        onValueChange={setPassword}
      />
      <Button type="submit" disabled={pending} className="mt-2">
        {pending ? "Création…" : "Créer mon compte"}
      </Button>
    </form>
  );
}
