"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type DrawerState = {
  open: boolean;
  toggle: () => void;
  close: () => void;
  /** Ref of the rail button, so focus returns to it when the drawer closes. */
  openerRef: React.RefObject<HTMLButtonElement | null>;
};

const DrawerContext = createContext<DrawerState | null>(null);

export function useDrawer(): DrawerState {
  const ctx = useContext(DrawerContext);
  if (!ctx) throw new Error("useDrawer must be used inside <ShellFrame>");
  return ctx;
}

/**
 * Desktop (lg+) navigation drawer state. The drawer opens OVER the page and
 * never pushes the content; it is always closed on load (no persistence).
 * Ctrl + B (⌘ + B) toggles it.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
      if (isDesktop && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <DrawerContext.Provider value={{ open, toggle, close, openerRef }}>
      <div className="flex flex-1 flex-col">{children}</div>
    </DrawerContext.Provider>
  );
}
