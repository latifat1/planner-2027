"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import {
  DEFAULT_THEME,
  THEMES,
  THEME_COOKIE,
  getTheme,
  parsePrefs,
  serializePrefs,
  type Theme,
  type ThemePrefs,
} from "@/lib/themes";
import { saveThemePrefs } from "@/app/theme-actions";
import { CloseIcon, PaletteIcon } from "@/components/icons";
import { Switch } from "@/components/ui/Switch";

declare global {
  interface Window {
    /** Set by the inline <head> script (src/lib/themes.ts themeScript). */
    __applyTheme?: () => void;
  }
}

const COLUMNS = 4;

function readPrefs(): ThemePrefs {
  const m = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`));
  return parsePrefs(m ? decodeURIComponent(m[1]) : null);
}

/** Writes the cookie and re-applies the theme on <html> at once (whole app). */
export function applyPrefs(prefs: ThemePrefs) {
  document.cookie = `${THEME_COOKIE}=${encodeURIComponent(serializePrefs(prefs))}; path=/; max-age=31536000; SameSite=Lax`;
  if (window.__applyTheme) window.__applyTheme();
  else document.documentElement.setAttribute("data-theme", prefs.theme);
}

type Placement = "rail" | "header";

/**
 * Palette button + theme picker: popover anchored to the button (rail,
 * desktop) or bottom sheet (header, phones). Native modal <dialog>: focus
 * kept inside, Escape closes, focus returns to the button.
 */
export function ThemePicker({ placement }: { placement: Placement }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [anchor, setAnchor] = useState<{ left: number; bottom: number } | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  function toggle() {
    if (placement === "rail" && buttonRef.current) {
      const r = buttonRef.current.getBoundingClientRect();
      // Next to the rail, bottom aligned with the button, never above the viewport.
      setAnchor({ left: r.right + 12, bottom: Math.max(12, window.innerHeight - r.bottom - 52) });
    }
    setOpen((o) => !o);
  }

  const rail = placement === "rail";
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label="Changer de thème"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Changer de thème"
        className={
          rail
            ? `flex size-10 items-center justify-center rounded-field border transition-colors ${
                open ? "border-accent bg-surface-muted text-accent-text" : "border-transparent text-text-muted hover:bg-surface-muted hover:text-accent-text"
              }`
            : "flex size-11 items-center justify-center rounded-full border border-text/70 text-text transition hover:border-accent hover:text-accent-text"
        }
      >
        <PaletteIcon width={rail ? 18 : 20} height={rail ? 18 : 20} />
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Thème"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false); // click outside (backdrop)
        }}
        style={rail && anchor ? { left: anchor.left, bottom: anchor.bottom, maxHeight: `calc(100dvh - ${anchor.bottom + 12}px)` } : undefined}
        className={
          rail
            ? "fixed top-auto right-auto m-0 w-[340px] overflow-y-auto rounded-card border border-border bg-surface p-0 text-text shadow-xl backdrop:bg-scrim/10"
            : "m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-card bg-surface p-0 text-text shadow-xl backdrop:bg-scrim/25"
        }
      >
        {open && <PickerBody onClose={() => setOpen(false)} />}
      </dialog>
    </>
  );
}

function PickerBody({ onClose }: { onClose: () => void }) {
  const id = useId();
  // Cookie = what is applied right now (set by the <head> script).
  const [prefs, setPrefs] = useState<ThemePrefs>(readPrefs);
  const [note, setNote] = useState<string | null>(null);
  const ordered = [...THEMES.filter((t) => t.scheme === "light"), ...THEMES.filter((t) => t.scheme === "dark")];
  const isActive = (t: Theme) =>
    prefs.followSystem ? (t.scheme === "dark" ? prefs.themeDark === t.id : prefs.theme === t.id) : prefs.theme === t.id;
  const [focusIndex, setFocusIndex] = useState(() => Math.max(0, ordered.findIndex(isActive)));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  function update(next: ThemePrefs) {
    setPrefs(next);
    applyPrefs(next); // immediate, whole app
    saveThemePrefs(next).then((r) => {
      setNote(r.error ?? (r.savedOnDeviceOnly ? "Enregistré sur cet appareil seulement." : null));
    });
  }

  function choose(t: Theme) {
    if (prefs.followSystem && t.scheme === "dark") update({ ...prefs, themeDark: t.id });
    else update({ ...prefs, theme: t.id });
  }

  function setFollow(on: boolean) {
    const current = getTheme(prefs.theme);
    // The day theme must be a light one: a dark theme chosen before becomes the evening theme.
    if (on && current?.scheme === "dark") update({ theme: DEFAULT_THEME, themeDark: current.id, followSystem: true });
    else update({ ...prefs, followSystem: on });
  }

  function onKeyDown(e: KeyboardEvent) {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS };
    let next: number | null = null;
    if (e.key in moves) next = Math.min(ordered.length - 1, Math.max(0, focusIndex + moves[e.key]));
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = ordered.length - 1;
    if (next === null) return;
    e.preventDefault();
    setFocusIndex(next);
    buttons.current[next]?.focus();
  }

  const section = (scheme: "light" | "dark", title: string) => (
    <section aria-labelledby={`${id}-${scheme}`} className="mt-3">
      <h3 id={`${id}-${scheme}`} className="font-sans text-[11px] font-semibold tracking-[0.18em] text-text-muted uppercase">
        {title}
      </h3>
      <div className="mt-1.5 grid grid-cols-4 gap-1">
        {ordered.map((t, i) =>
          t.scheme !== scheme ? null : (
            <Swatch
              key={t.id}
              theme={t}
              active={isActive(t)}
              caption={prefs.followSystem && isActive(t) ? (t.scheme === "dark" ? "Soir" : "Jour") : null}
              tabIndex={i === focusIndex ? 0 : -1}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              onClick={() => {
                setFocusIndex(i);
                choose(t);
              }}
            />
          ),
        )}
      </div>
    </section>
  );

  const evening = getTheme(prefs.themeDark);
  return (
    <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:p-5 lg:pb-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">Thème</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="flex size-8 items-center justify-center rounded-full border border-border text-text-muted hover:bg-surface-muted hover:text-text"
        >
          <CloseIcon width={14} height={14} />
        </button>
      </div>

      <div role="group" aria-label="Thèmes (flèches pour naviguer)" onKeyDown={onKeyDown}>
        {section("light", "Clairs")}
        {section("dark", "Sombres")}
      </div>

      <div className="mt-3 border-t border-border pt-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-text">Suivre mon appareil</p>
            <p className="text-xs text-text-muted">
              Le soir : {evening?.name ?? "Minuit"}
              {prefs.followSystem && <span className="block">Choisis-le parmi les thèmes sombres.</span>}
            </p>
          </div>
          <Switch checked={prefs.followSystem} onChange={setFollow} label="Suivre le mode clair ou sombre de mon appareil" />
        </div>
        <p className="mt-2.5 flex items-center gap-2.5 text-sm text-text-muted" aria-disabled>
          <span aria-hidden className="size-5 rounded-full bg-[conic-gradient(var(--color-tile-clay),var(--color-tile-ocean),var(--color-tile-sage),var(--color-tile-umber),var(--color-tile-clay))]" />
          Créer mon thème · bientôt
        </p>
        {note && <p role="status" className="mt-2 text-xs text-text-muted">{note}</p>}
      </div>
    </div>
  );
}

function Swatch({
  theme: t,
  active,
  caption,
  tabIndex,
  onClick,
  ref,
}: {
  theme: Theme;
  active: boolean;
  caption: string | null;
  tabIndex: number;
  onClick: () => void;
  ref: (el: HTMLButtonElement | null) => void;
}) {
  const c = t.colors;
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      aria-label={`${t.name}${t.premium ? ", Premium" : ""}`}
      tabIndex={tabIndex}
      onClick={onClick}
      className={`flex flex-col items-center gap-0.5 rounded-field border-2 px-0.5 pt-1.5 pb-1 text-center transition focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none ${
        active ? "border-accent" : "border-transparent hover:bg-surface-muted"
      }`}
    >
      {/* Preview: background, surface, accent and secondary of the theme itself. */}
      <span aria-hidden className="relative size-9 rounded-full border border-border" style={{ background: c.background }}>
        <span className="absolute inset-[4px] rounded-full" style={{ background: c.surface }} />
        <span className="absolute bottom-[8px] left-[8px] size-2.5 rounded-full" style={{ background: c.accent }} />
        <span className="absolute top-[7px] right-[8px] size-[7px] rounded-full" style={{ background: c.secondary }} />
      </span>
      <span className="text-[11px] leading-tight font-medium text-text">{t.name}</span>
      {t.premium && (
        <span className="rounded-full bg-accent/15 px-1.5 text-[9px] leading-4 font-semibold text-accent-text">Premium</span>
      )}
      {caption && <span className="text-[9px] leading-3 text-text-muted">{caption}</span>}
    </button>
  );
}
