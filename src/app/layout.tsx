import type { Metadata } from "next";
import { Fraunces, Inter } from "next/font/google";
import { DEFAULT_THEME, themeCss, themeScript } from "@/lib/themes";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Planner 2027",
    template: "%s · Planner 2027",
  },
  description:
    "Vision board, calendrier, to-do listes et rappels pour faire de 2027 ton année.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by the <head> script before the first paint (cookie
    // "planner-theme"): reading the cookie here would make every route blocking
    // under cacheComponents. Hence suppressHydrationWarning on <html> only.
    <html
      lang="fr"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${inter.variable} ${fraunces.variable} h-full antialiased`}
    >
      <head>
        {/* All themes, generated from src/lib/themes.ts */}
        <style dangerouslySetInnerHTML={{ __html: themeCss() }} />
        <script dangerouslySetInnerHTML={{ __html: themeScript() }} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
