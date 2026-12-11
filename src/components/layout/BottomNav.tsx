import { BottomNavLinks } from "./NavLinks";

/** Fixed bottom tab bar, below lg only. */
export function BottomNav() {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <div className="mx-auto max-w-3xl">
        <BottomNavLinks />
      </div>
    </nav>
  );
}
