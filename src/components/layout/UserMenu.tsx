"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { UserIcon } from "@/components/icons";

type UserMenuProps = {
  avatarUrl: string | null;
  firstName: string | null;
};

export function UserMenu({ avatarUrl, firstName }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // Close on outside click and on Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Ouvrir le menu du compte"
        className="flex size-11 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-muted text-text-muted transition hover:border-accent"
      >
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL, already resized
          <img src={avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          <UserIcon width={20} height={20} />
        )}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-field border border-border bg-surface py-1 shadow-lg"
        >
          {firstName && (
            <p className="truncate px-4 pt-2 pb-1 text-xs text-text-muted">{firstName}</p>
          )}
          <Link
            href="/accueil#profil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-sm text-text hover:bg-surface-muted"
          >
            Mon profil
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              role="menuitem"
              className="block w-full px-4 py-2.5 text-left text-sm text-accent-text hover:bg-surface-muted"
            >
              Se déconnecter
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
