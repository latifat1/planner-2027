"use client";

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name (the visible label is often elsewhere). */
  label: string;
  disabled?: boolean;
  /** "light" on surfaces, "dark" on accent backgrounds. */
  tone?: "light" | "dark";
  className?: string;
};

/** On/off switch (button role="switch"), 52×30 like the mockup. */
export function Switch({ checked, onChange, label, disabled, tone = "light", className = "" }: SwitchProps) {
  const off = tone === "dark" ? "bg-on-accent/25" : "bg-border";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? (tone === "dark" ? "bg-accent" : "bg-secondary") : off
      } ${className}`}
    >
      <span
        aria-hidden
        className={`absolute size-[22px] rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-[26px]" : "translate-x-1"
        }`}
      />
    </button>
  );
}
