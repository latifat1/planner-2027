import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileBlock } from "./_components/ProfileBlock";
import { YearBanner } from "./_components/YearBanner";
import { NavCards } from "./_components/NavCards";
import { ProfileSkeleton, YearBannerSkeleton } from "./_components/Skeletons";
import { DesktopHome } from "./_components/desktop/DesktopHome";

export const metadata: Metadata = { title: "Accueil" };

// Two layouts (structures differ too much for one responsive tree):
// - < lg: mobile home (docs/maquette/accueil.png), unchanged.
// - ≥ lg: desktop home (docs/maquette/accueil-ordinateur-B-menu-gauche.png).
// Each data section streams in its own Suspense and starts with
// `await connection()` (see CLAUDE.md). getViewer() is cached per request.
export default function HomePage() {
  return (
    <>
      <main className="flex flex-col gap-8 sm:gap-10 lg:hidden">
        <Suspense fallback={<ProfileSkeleton />}>
          <ProfileBlock />
        </Suspense>

        <Suspense fallback={<YearBannerSkeleton />}>
          <YearBanner />
        </Suspense>

        <NavCards />
      </main>

      <main className="hidden lg:block">
        <DesktopHome />
      </main>
    </>
  );
}
