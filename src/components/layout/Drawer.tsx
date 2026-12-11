"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useDrawer } from "./ShellFrame";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Full menu (240px) sliding OVER the page from the left, with a scrim.
 * Closes on: scrim click, Escape, any link click, close button.
 * Focus is trapped inside while open and returns to the rail button on close.
 * Content is server-rendered (children); this component only handles behavior.
 */
export function Drawer({ children }: { children: ReactNode }) {
  const { open, close, openerRef } = useDrawer();
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);

  // Focus management: first focusable on open, opener on close.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      openerRef.current?.focus();
    }
  }, [open, openerRef]);

  // Escape + focus trap (Tab / Shift+Tab cycle inside the panel).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panelRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !panelRef.current.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <div className="hidden lg:block">
      {/* Scrim (ink ~20 %) */}
      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-40 bg-scrim/20 transition-opacity duration-200 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        ref={panelRef}
        id="app-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        // Closed: off-screen AND invisible (not focusable, hidden from AT) once the slide ends.
        inert={!open}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) close(); // any link closes the menu
        }}
        // Visibility is animated only when closing: when opening it must be visible at
        // once, otherwise the first frame is still "hidden" and focus() is refused.
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col border-r border-border bg-background px-4 py-8 shadow-2xl duration-200 ease-out ${
          open ? "visible translate-x-0 transition-transform" : "invisible -translate-x-full transition-[transform,visibility]"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
