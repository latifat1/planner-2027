import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
};

export function Input({ label, name, id, className = "", ...props }: InputProps) {
  const inputId = id ?? name;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        className={`rounded-field border border-line bg-white px-4 py-2.5 text-ink placeholder:text-stone/60 focus:border-clay focus:outline-none focus:ring-2 focus:ring-clay/20 ${className}`}
        {...props}
      />
    </div>
  );
}
