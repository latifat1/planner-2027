// Interface themes: the ONLY place where theme colors are defined.
// Adding a theme = adding an entry to THEMES (nothing else: the CSS, the
// inline <head> script, the picker and the contrast test read this list).
// Pure module (no React): used by the root layout, client components,
// Server Actions and `npm test`.

export type ThemeScheme = "light" | "dark";

/** Semantic tokens (see globals.css): every theme defines all of them. */
export const TOKENS = [
  "background",
  "surface",
  "surface-muted",
  "border",
  "text",
  "text-muted",
  "accent",
  "accent-hover",
  "accent-text",
  "on-accent",
  "secondary",
  "on-secondary",
  "inverse",
  "inverse-text",
  "scrim",
  "success",
  "info",
  "tile-clay",
  "tile-sage",
  "tile-ocean",
  "tile-umber",
  "tile-taupe",
  "tile-moss",
  "tile-slate",
  "tile-ink",
  "tile-clay-text",
  "tile-sage-text",
  "tile-ocean-text",
  "tile-umber-text",
  "tile-taupe-text",
  "tile-moss-text",
  "tile-slate-text",
  "tile-ink-text",
] as const;

export type Token = (typeof TOKENS)[number];
export type ThemeColors = Record<Token, string>;

export type Theme = {
  id: string;
  name: string;
  /** "Clair · par défaut", "Sombre · luxe"… */
  label: string;
  scheme: ThemeScheme;
  /** Marked "Premium" in the picker (usable by everyone for now). */
  premium?: boolean;
  colors: ThemeColors;
};

// ---------------------------------------------------------------------------
// Shared palettes
// ---------------------------------------------------------------------------

/** Tile backgrounds (white text on them): user content colors, same everywhere. */
const TILES = {
  "tile-clay": "#9e3f1e",
  "tile-sage": "#2f6b5a",
  "tile-ocean": "#3a5ba0",
  "tile-umber": "#6b5a4c",
  "tile-taupe": "#7a6a60",
  "tile-moss": "#4a6355",
  "tile-slate": "#3a4448",
  "tile-ink": "#1f2a2e",
} as const;

/** Tile hues as text on light surfaces. */
const TILE_TEXT_LIGHT = {
  "tile-clay-text": "#9e3f1e",
  "tile-sage-text": "#2f6b5a",
  "tile-ocean-text": "#3a5ba0",
  "tile-umber-text": "#6b5a4c",
  "tile-taupe-text": "#7a6a60",
  "tile-moss-text": "#4a6355",
  "tile-slate-text": "#3a4448",
  "tile-ink-text": "#1f2a2e",
} as const;

/** Tile hues as text on dark surfaces (lighter, same family). */
const TILE_TEXT_DARK = {
  "tile-clay-text": "#f0a07e",
  "tile-sage-text": "#8fcbb5",
  "tile-ocean-text": "#a3bcef",
  "tile-umber-text": "#d1bfae",
  "tile-taupe-text": "#d4c6bc",
  "tile-moss-text": "#a9c9b5",
  "tile-slate-text": "#b9c4c8",
  "tile-ink-text": "#e8ecee",
} as const;

const light = (c: Omit<ThemeColors, keyof typeof TILES | keyof typeof TILE_TEXT_LIGHT | "success" | "info"> &
  Partial<Pick<ThemeColors, "success" | "info">>): ThemeColors => ({
  success: "#2f6b5a",
  info: "#3a5ba0",
  ...TILES,
  ...TILE_TEXT_LIGHT,
  ...c,
});

const dark = (c: Omit<ThemeColors, keyof typeof TILES | keyof typeof TILE_TEXT_DARK | "success" | "info" | "scrim"> &
  Partial<Pick<ThemeColors, "success" | "info" | "scrim">>): ThemeColors => ({
  success: "#86c9ad",
  info: "#a3bcef",
  scrim: "#000000",
  ...TILES,
  ...TILE_TEXT_DARK,
  ...c,
});

// ---------------------------------------------------------------------------
// The 12 themes (docs/maquette/palette.png)
// ---------------------------------------------------------------------------

export const THEMES: Theme[] = [
  // ----------------------------------------------------------------- Clairs
  {
    id: "terracotta",
    name: "Terracotta",
    label: "Clair · par défaut",
    scheme: "light",
    colors: light({
      background: "#fbf7f1",
      surface: "#ffffff",
      "surface-muted": "#f3ece2",
      border: "#e6ded2",
      text: "#1f2a2e",
      "text-muted": "#5b6468",
      accent: "#c2562f",
      "accent-hover": "#9e3f1e",
      "accent-text": "#9e3f1e",
      "on-accent": "#ffffff",
      secondary: "#1f2a2e",
      "on-secondary": "#ffffff",
      inverse: "#1f2a2e",
      "inverse-text": "#ffffff",
      scrim: "#1f2a2e",
    }),
  },
  {
    id: "sauge",
    name: "Sauge",
    label: "Clair",
    scheme: "light",
    colors: light({
      background: "#f5f8f4",
      surface: "#ffffff",
      "surface-muted": "#e7efe7",
      border: "#d8e3d8",
      text: "#1d2b25",
      "text-muted": "#54625b",
      accent: "#2f6b5a",
      "accent-hover": "#245446",
      "accent-text": "#2a6252",
      "on-accent": "#ffffff",
      secondary: "#c9a15e",
      "on-secondary": "#1d2b25",
      inverse: "#1d2b25",
      "inverse-text": "#ffffff",
      scrim: "#1d2b25",
    }),
  },
  {
    id: "ocean",
    name: "Océan",
    label: "Clair",
    scheme: "light",
    colors: light({
      background: "#f5f8fc",
      surface: "#ffffff",
      "surface-muted": "#e6eef8",
      border: "#d5e0ee",
      text: "#1a2640",
      "text-muted": "#515e78",
      accent: "#3a5ba0",
      "accent-hover": "#2d4880",
      "accent-text": "#34528f",
      "on-accent": "#ffffff",
      secondary: "#5ab4ae",
      "on-secondary": "#1a2640",
      inverse: "#1a2640",
      "inverse-text": "#ffffff",
      scrim: "#1a2640",
    }),
  },
  {
    id: "lavande",
    name: "Lavande",
    label: "Clair",
    scheme: "light",
    colors: light({
      background: "#f8f6fb",
      surface: "#ffffff",
      "surface-muted": "#eee8f5",
      border: "#e0d8ea",
      text: "#2a2238",
      "text-muted": "#5f576d",
      accent: "#7b4fa0",
      "accent-hover": "#643e85",
      "accent-text": "#6c4590",
      "on-accent": "#ffffff",
      secondary: "#e2a3c6",
      "on-secondary": "#2a2238",
      inverse: "#2a2238",
      "inverse-text": "#ffffff",
      scrim: "#2a2238",
    }),
  },
  {
    id: "rose-poudre",
    name: "Rose poudré",
    label: "Clair",
    scheme: "light",
    colors: light({
      background: "#fcf6f7",
      surface: "#ffffff",
      "surface-muted": "#f6e8eb",
      border: "#ecd9de",
      text: "#33202a",
      "text-muted": "#69535e",
      accent: "#b53d66",
      "accent-hover": "#963153",
      "accent-text": "#a1355b",
      "on-accent": "#ffffff",
      secondary: "#e2a83a",
      "on-secondary": "#33202a",
      inverse: "#33202a",
      "inverse-text": "#ffffff",
      scrim: "#33202a",
    }),
  },
  {
    id: "soleil",
    name: "Soleil",
    label: "Clair · vibrant",
    scheme: "light",
    colors: light({
      background: "#fffaf0",
      surface: "#ffffff",
      "surface-muted": "#fbefd6",
      border: "#efe0bf",
      text: "#2b2418",
      "text-muted": "#665b45",
      // Bright orange of the mockup: white text would fail AA → dark text.
      accent: "#e3891f",
      "accent-hover": "#eb9a3c", // lighter on hover (dark text)
      "accent-text": "#94560c",
      "on-accent": "#2b2418",
      secondary: "#1f6b70",
      "on-secondary": "#ffffff",
      inverse: "#2b2418",
      "inverse-text": "#ffffff",
      scrim: "#2b2418",
    }),
  },
  {
    id: "monochrome",
    name: "Monochrome",
    label: "Clair · épuré",
    scheme: "light",
    colors: light({
      background: "#fafafa",
      surface: "#ffffff",
      "surface-muted": "#f0f0f0",
      border: "#e0e0e0",
      text: "#111111",
      "text-muted": "#595959",
      accent: "#111111",
      "accent-hover": "#333333",
      "accent-text": "#111111",
      "on-accent": "#ffffff",
      // Mockup grey #888 + white text fails AA → slightly darker grey.
      secondary: "#6b6b6b",
      "on-secondary": "#ffffff",
      inverse: "#111111",
      "inverse-text": "#ffffff",
      scrim: "#111111",
    }),
  },

  // ---------------------------------------------------------------- Sombres
  {
    id: "minuit",
    name: "Minuit",
    label: "Sombre",
    scheme: "dark",
    colors: dark({
      background: "#15191b",
      surface: "#1e2427",
      "surface-muted": "#272e32",
      border: "#353d42",
      text: "#eceff0",
      "text-muted": "#a4adb1",
      accent: "#e07a50",
      "accent-hover": "#ea9069",
      "accent-text": "#f09a75",
      "on-accent": "#15191b",
      secondary: "#7fb8a0",
      "on-secondary": "#15191b",
      inverse: "#2b3438",
      "inverse-text": "#f4f6f7",
    }),
  },
  {
    id: "foret",
    name: "Forêt",
    label: "Sombre",
    scheme: "dark",
    colors: dark({
      background: "#112019",
      surface: "#182a21",
      "surface-muted": "#20352a",
      border: "#2d4437",
      text: "#e7f0ea",
      "text-muted": "#a2b7aa",
      accent: "#7fb88a",
      "accent-hover": "#95c79f",
      "accent-text": "#9ccba6",
      "on-accent": "#112019",
      secondary: "#e2c27e",
      "on-secondary": "#112019",
      inverse: "#24392d",
      "inverse-text": "#f0f6f2",
    }),
  },
  {
    id: "or-noir",
    name: "Or & Noir",
    label: "Sombre · luxe",
    scheme: "dark",
    premium: true,
    colors: dark({
      background: "#121212",
      surface: "#1c1c1c",
      "surface-muted": "#262626",
      border: "#353535",
      text: "#f2ede3",
      "text-muted": "#b2aa97",
      accent: "#d4a840",
      "accent-hover": "#e0ba5a",
      "accent-text": "#e2be62",
      "on-accent": "#121212",
      secondary: "#f2ede3",
      "on-secondary": "#121212",
      inverse: "#2a2722",
      "inverse-text": "#f7f2e8",
    }),
  },
  {
    id: "nuit-etoilee",
    name: "Nuit étoilée",
    label: "Sombre",
    scheme: "dark",
    premium: true,
    colors: dark({
      background: "#141733",
      surface: "#1c2044",
      "surface-muted": "#252a54",
      border: "#353b6c",
      text: "#ecedfb",
      "text-muted": "#a9add4",
      accent: "#9c8cff",
      "accent-hover": "#b0a3ff",
      "accent-text": "#b9adff",
      "on-accent": "#141733",
      secondary: "#f2c14e",
      "on-secondary": "#141733",
      inverse: "#2b305e",
      "inverse-text": "#f5f5ff",
    }),
  },
  {
    id: "bordeaux",
    name: "Bordeaux",
    label: "Sombre · chaud",
    scheme: "dark",
    premium: true,
    colors: dark({
      background: "#1e1214",
      surface: "#2a1a1d",
      "surface-muted": "#352226",
      border: "#472e33",
      text: "#f6e9eb",
      "text-muted": "#c4aab0",
      accent: "#e0707f",
      "accent-hover": "#ea8794",
      "accent-text": "#f0939f",
      "on-accent": "#1e1214",
      secondary: "#f0c373",
      "on-secondary": "#1e1214",
      inverse: "#3b252a",
      "inverse-text": "#fbf1f2",
    }),
  },
];

export const DEFAULT_THEME = "terracotta";
export const DEFAULT_DARK_THEME = "minuit";

export const getTheme = (id: string | null | undefined): Theme | undefined => THEMES.find((t) => t.id === id);
export const isThemeId = (id: unknown, scheme?: ThemeScheme): id is string =>
  typeof id === "string" && THEMES.some((t) => t.id === id && (!scheme || t.scheme === scheme));

// ---------------------------------------------------------------------------
// Preferences (cookie + profiles.theme / theme_dark / follow_system)
// ---------------------------------------------------------------------------

export type ThemePrefs = {
  /** Theme used by day (or always when followSystem is off). */
  theme: string;
  /** Dark theme used when the device is in dark mode ("Thème du soir"). */
  themeDark: string;
  followSystem: boolean;
};

export const DEFAULT_PREFS: ThemePrefs = { theme: DEFAULT_THEME, themeDark: DEFAULT_DARK_THEME, followSystem: false };

/** Cookie read by the inline <head> script: "terracotta|minuit|0". One year. */
export const THEME_COOKIE = "planner-theme";

export const serializePrefs = (p: ThemePrefs) => `${p.theme}|${p.themeDark}|${p.followSystem ? 1 : 0}`;

export function parsePrefs(value: string | null | undefined): ThemePrefs {
  const [theme, themeDark, follow] = (value ?? "").split("|");
  return {
    theme: isThemeId(theme) ? theme : DEFAULT_THEME,
    themeDark: isThemeId(themeDark, "dark") ? themeDark : DEFAULT_DARK_THEME,
    followSystem: follow === "1",
  };
}

/** Theme to display for these preferences and the device mode. */
export const resolveThemeId = (p: ThemePrefs, deviceDark: boolean) =>
  p.followSystem && deviceDark ? p.themeDark : p.theme;

// ---------------------------------------------------------------------------
// CSS + inline script (root layout)
// ---------------------------------------------------------------------------

/** `[data-theme="x"]{--color-…}` for every theme (overrides the @theme defaults). */
export function themeCss(): string {
  return THEMES.map((t) => {
    const vars = TOKENS.map((k) => `--color-${k}:${t.colors[k]}`).join(";");
    return `[data-theme="${t.id}"]{${vars};color-scheme:${t.scheme}}`;
  }).join("\n");
}

/**
 * Runs in <head> BEFORE the first paint: reads the cookie, sets data-theme
 * on <html> (no flash), and follows the device when asked. Exposes
 * window.__applyTheme() so the picker re-applies after writing the cookie.
 */
export function themeScript(): string {
  const schemes = Object.fromEntries(THEMES.map((t) => [t.id, t.scheme]));
  return `(function(){try{var S=${JSON.stringify(schemes)},D=${JSON.stringify(DEFAULT_THEME)},N=${JSON.stringify(DEFAULT_DARK_THEME)},q=window.matchMedia("(prefers-color-scheme: dark)");function a(){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]*)/),p=m?decodeURIComponent(m[1]).split("|"):[],t=S[p[0]]?p[0]:D,n=S[p[1]]==="dark"?p[1]:N,id=p[2]==="1"&&q.matches?n:t;document.documentElement.setAttribute("data-theme",id)}a();q.addEventListener("change",a);window.__applyTheme=a}catch(e){}})()`;
}

// ---------------------------------------------------------------------------
// Contrast (WCAG 2.x) — used by the test
// ---------------------------------------------------------------------------

function luminance(hex: string): number {
  const n = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
