"use server";

import { createClient } from "@/lib/supabase/server";
import { isThemeId, type ThemePrefs } from "@/lib/themes";

export type ThemeActionResult = { error?: string; savedOnDeviceOnly?: boolean };

/**
 * Saves the theme preferences in the profile (to find them again on another
 * device). The client has already applied the theme and written the cookie
 * read by the <head> script (setting it here would refresh the whole page).
 */
export async function saveThemePrefs(input: ThemePrefs): Promise<ThemeActionResult> {
  if (!isThemeId(input?.theme) || !isThemeId(input?.themeDark, "dark") || typeof input.followSystem !== "boolean") {
    return { error: "Thème inconnu." };
  }
  const prefs: ThemePrefs = { theme: input.theme, themeDark: input.themeDark, followSystem: input.followSystem };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { savedOnDeviceOnly: true };

  const { error } = await supabase
    .from("profiles")
    .update({ theme: prefs.theme, theme_dark: prefs.themeDark, follow_system: prefs.followSystem })
    .eq("id", userId);
  if (error) {
    if (process.env.NODE_ENV === "development") console.error("[theme]", error.code, error.message);
    // Column missing before the themes migration: the cookie still works.
    return { savedOnDeviceOnly: true };
  }
  return {};
}
