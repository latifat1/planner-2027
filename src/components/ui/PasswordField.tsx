"use client";

import { useState, type InputHTMLAttributes } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/icons";
import { PASSWORD_MIN_LENGTH, checkPassword, type PasswordStrength } from "@/lib/password";

type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  label: string;
  name: string;
  /**
   * New password (sign-up, change): shows the rules, the remaining issues and the
   * strength meter. Off for sign-in, where old passwords must keep working.
   */
  withStrength?: boolean;
  /** To refuse a password containing the e-mail address. */
  email?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

const STRENGTH_STYLE: Record<PasswordStrength, { bar: string; text: string }> = {
  faible: { bar: "bg-accent", text: "text-accent-text" },
  moyen: { bar: "bg-tile-umber", text: "text-text" },
  solide: { bar: "bg-success", text: "text-success" },
};

/** Password input with a show / hide button and, for new passwords, a strength meter. */
export function PasswordField({
  label,
  name,
  id,
  withStrength = false,
  email,
  value: controlled,
  onValueChange,
  className = "",
  ...props
}: PasswordFieldProps) {
  const inputId = id ?? name;
  const [own, setOwn] = useState("");
  const value = controlled ?? own;
  const [visible, setVisible] = useState(false);
  const check = withStrength ? checkPassword(value, { email }) : null;
  const style = check ? STRENGTH_STYLE[check.strength] : null;
  const describedBy = withStrength ? `${inputId}-rules ${inputId}-strength` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-text">
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => {
            setOwn(e.target.value);
            onValueChange?.(e.target.value);
          }}
          aria-describedby={describedBy}
          aria-invalid={check && value && check.issues.length ? true : undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`w-full rounded-field border border-border bg-surface py-2.5 pr-12 pl-4 text-text placeholder:text-text-muted/60 focus:border-accent focus:ring-2 focus:ring-accent/20 focus:outline-none ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-controls={inputId}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-field text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>

      {check && style && (
        <>
          <div className="flex items-center gap-3" id={`${inputId}-strength`}>
            <div
              role="meter"
              aria-label="Force du mot de passe"
              aria-valuemin={0}
              aria-valuemax={3}
              aria-valuenow={check.score}
              aria-valuetext={value ? check.strength : "vide"}
              className="grid flex-1 grid-cols-3 gap-1"
            >
              {[1, 2, 3].map((n) => (
                <span key={n} className={`h-1.5 rounded-full ${n <= check.score ? style.bar : "bg-surface-muted"}`} />
              ))}
            </div>
            <p aria-live="polite" className="w-28 text-right text-xs text-text-muted">
              {value ? (
                <>
                  Force : <span className={`font-semibold ${style.text}`}>{check.strength}</span>
                </>
              ) : (
                "Force : —"
              )}
            </p>
          </div>
          <div id={`${inputId}-rules`} className="text-xs text-text-muted">
            {value && check.issues.length ? (
              <ul className="flex flex-col gap-0.5">
                {check.issues.map((issue) => (
                  <li key={issue} className="text-accent-text">
                    {issue}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                Au moins {PASSWORD_MIN_LENGTH} caractères, avec une minuscule, une majuscule et un chiffre.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
