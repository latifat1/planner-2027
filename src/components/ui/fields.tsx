import type { ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export const fieldClasses =
  "w-full rounded-field border border-line bg-white px-4 py-2.5 text-ink placeholder:text-stone/60 focus:border-clay focus:outline-none focus:ring-2 focus:ring-clay/20 disabled:opacity-60";

export function Field({ label, htmlFor, hint, children }: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-stone">{hint}</p>}
    </div>
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${fieldClasses} ${props.className ?? ""}`} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${fieldClasses} resize-none ${props.className ?? ""}`} />;
}
