"use client";

import { useEffect } from "react";
import { THEME_COOKIE, serializePrefs, type ThemePrefs } from "@/lib/themes";
import { applyPrefs } from "./ThemePicker";

/**
 * Once per page load: if the theme saved in the profile differs from this
 * device's cookie (changed on another device), the profile wins.
 */
export function ThemeSync({ prefs }: { prefs: ThemePrefs | null }) {
  useEffect(() => {
    if (!prefs) return;
    const m = document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`));
    const current = m ? decodeURIComponent(m[1]) : null;
    if (current !== serializePrefs(prefs)) applyPrefs(prefs);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on mount only: later changes come from this device
  }, []);
  return null;
}
