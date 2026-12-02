import type { ReactNode } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";

/**
 * Shell of the signed-in area.
 * - < lg: top header + content column (max-w-3xl) + fixed bottom tab bar.
 * - ≥ lg: fixed left sidebar (240px), no top header, wide content (max 1280px;
 *   no max for pages that render an element with `data-wide`, e.g. /vision).
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Sidebar />
      <div className="flex flex-1 flex-col lg:pl-60">
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-28 sm:px-8 lg:max-w-7xl lg:px-10 lg:py-6 xl:px-14 xl:py-8 lg:has-[[data-wide]]:max-w-none">
          <AppHeader />
          {children}
        </div>
      </div>
      <BottomNav />
    </>
  );
}
