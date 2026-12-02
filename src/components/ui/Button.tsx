import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "dark" | "secondary" | "ghost";

const variants: Record<Variant, string> = {
  primary: "bg-clay text-white hover:bg-clay-dark",
  dark: "bg-ink text-white hover:bg-ink/85",
  secondary: "border border-line bg-white text-ink hover:bg-sand",
  ghost: "text-clay-dark hover:bg-sand",
};

export const buttonClasses = (variant: Variant = "primary", extra = "") =>
  `inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${extra}`;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return <button className={buttonClasses(variant, className)} {...props} />;
}
