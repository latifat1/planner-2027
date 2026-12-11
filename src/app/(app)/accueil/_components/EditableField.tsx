"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  updateProfileField,
  type EditableProfileField,
} from "@/app/(app)/profile-actions";

type EditableFieldProps = {
  field: EditableProfileField;
  value: string | null;
  label: string;
  /** Shown (clickable) when the value is empty. */
  placeholder: string;
  maxLength: number;
  multiline?: boolean;
  /** Typography shared by display and edit modes. */
  className?: string;
  /** Display a non-empty value between French quotes « … ». */
  quoted?: boolean;
  as?: "h1" | "p";
  /** Extra classes for the display button only (e.g. line-clamp). */
  displayClassName?: string;
};

export function EditableField({
  field,
  value: initialValue,
  label,
  placeholder,
  maxLength,
  multiline = false,
  className = "",
  quoted = false,
  as: Tag = "p",
  displayClassName = "",
}: EditableFieldProps) {
  const [value, setValue] = useState(initialValue ?? "");
  const [draft, setDraft] = useState(value);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  // Resync when the server value changes (e.g. edited in the other
  // mobile/desktop tree, then refresh()) — unless the user is typing here.
  const [lastServerValue, setLastServerValue] = useState(initialValue);
  if (initialValue !== lastServerValue) {
    setLastServerValue(initialValue);
    if (!editing && !pending) setValue(initialValue ?? "");
  }

  function startEditing() {
    setDraft(value);
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setDraft(value);
    setEditing(false);
  }

  function save() {
    const next = draft.replace(/\s+/g, " ").trim();
    setEditing(false);
    if (next === value) return;

    const previous = value;
    setValue(next); // optimistic
    setError(null);
    startTransition(async () => {
      const result = await updateProfileField(field, next);
      if (result.error) {
        setValue(previous);
        setError(result.error);
      }
    });
  }

  const inputClasses = `w-full rounded-field border border-accent bg-surface px-3 py-1 text-text focus:outline-none focus:ring-2 focus:ring-accent/20 ${className}`;

  return (
    <div className="w-full">
      {editing ? (
        multiline ? (
          <textarea
            ref={inputRef}
            aria-label={label}
            value={draft}
            maxLength={maxLength}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                save();
              } else if (e.key === "Escape") cancel();
            }}
            className={`resize-none ${inputClasses}`}
          />
        ) : (
          <input
            ref={inputRef}
            aria-label={label}
            value={draft}
            maxLength={maxLength}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter") save();
              else if (e.key === "Escape") cancel();
            }}
            className={inputClasses}
          />
        )
      ) : (
        <Tag className="w-full">
          <button
            type="button"
            onClick={startEditing}
            disabled={pending}
            aria-label={`Modifier : ${label}`}
            title="Cliquer pour modifier"
            className={`-mx-2 w-[calc(100%+1rem)] cursor-text rounded-field px-2 text-center transition-colors sm:text-left hover:bg-surface-muted focus-visible:bg-surface-muted disabled:cursor-wait disabled:opacity-60 ${className} ${displayClassName} ${value ? "" : "italic opacity-60"}`}
          >
            {value ? (quoted ? `« ${value} »` : value) : placeholder}
          </button>
        </Tag>
      )}

      {pending && (
        <p role="status" className="mt-1 text-xs text-text-muted">
          Enregistrement…
        </p>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-accent-text">
          {error}
        </p>
      )}
    </div>
  );
}
