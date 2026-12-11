import { Suspense, type ReactNode } from "react";
import { getViewer } from "@/lib/profile";
import { parsePrefs, serializePrefs } from "@/lib/themes";
import { ThemeSync } from "@/components/layout/ThemeSync";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";
import { ShellFrame } from "@/components/layout/ShellFrame";

/**
 * Shell of the signed-in area.
 * - < lg: top header + content column (max-w-3xl) + fixed bottom tab bar.
 * - ≥ lg: 72px icon rail, always visible; the content is offset by exactly
 *   72px and never moves. The full menu (240px) opens OVER the page
 *   (Ctrl + B), always closed on load. Content: max 1280px, no max for pages
 *   that render an element with `data-wide` (e.g. /vision).
 */
async function ThemeSyncLoader() {
  // getViewer() starts with `await connection()` (CLAUDE.md rule); cached per request.
  const { profile } = await getViewer();
  const saved =
    profile && "theme" in profile
      ? parsePrefs(serializePrefs({ theme: profile.theme, themeDark: profile.theme_dark, followSystem: profile.follow_system }))
      : null; // before the themes migration: the cookie alone is used
  return <ThemeSync prefs={saved} />;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ShellFrame>
      <Sidebar />
      <div className="flex flex-1 flex-col lg:pl-[72px]">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-28 sm:px-8 lg:max-w-7xl lg:px-10 lg:py-6 xl:px-14 xl:py-8 lg:has-[[data-wide]]:max-w-none">
          <AppHeader />
          {children}
        </div>
      </div>
      <BottomNav />
      <Suspense fallback={null}>
        <ThemeSyncLoader />
      </Suspense>
    </ShellFrame>
  );
}
