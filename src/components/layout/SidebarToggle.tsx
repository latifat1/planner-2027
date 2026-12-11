"use client";

import { useDrawer } from "./ShellFrame";

const chevron = (direction: "right" | "left") => (
  <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {direction === "right" ? <path d="m9 6 6 6-6 6" /> : <path d="m15 6-6 6 6 6" />}
  </svg>
);

const buttonClass =
  "flex size-8 shrink-0 items-center justify-center rounded-field border border-border bg-surface text-text transition hover:border-accent";

/** Rail button: opens the drawer. Focus comes back here when it closes. */
export function DrawerOpenButton() {
  const { open, toggle, openerRef } = useDrawer();
  return (
    <button
      ref={openerRef}
      type="button"
      onClick={toggle}
      aria-label="Ouvrir le menu (Ctrl + B)"
      aria-expanded={open}
      aria-controls="app-drawer"
      title="Ouvrir le menu (Ctrl + B)"
      className={buttonClass}
    >
      {chevron("right")}
    </button>
  );
}

/** Drawer button: closes it. */
export function DrawerCloseButton() {
  const { open, close } = useDrawer();
  return (
    <button
      type="button"
      onClick={close}
      aria-label="Fermer le menu (Échap)"
      aria-expanded={open}
      aria-controls="app-drawer"
      title="Fermer le menu (Échap)"
      className={buttonClass}
    >
      {chevron("left")}
    </button>
  );
}
