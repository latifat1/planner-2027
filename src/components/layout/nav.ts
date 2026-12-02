// Single source of truth for the signed-in navigation (sidebar + bottom bar).

export type NavIconName = "home" | "compass" | "calendar" | "week" | "bell";

export type NavItem = {
  href: string;
  label: string;
  /** Short label for the mobile bottom bar. */
  shortLabel: string;
  icon: NavIconName;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/accueil", label: "Accueil", shortLabel: "Accueil", icon: "home" },
  { href: "/vision", label: "Vision board", shortLabel: "Vision", icon: "compass" },
  { href: "/calendrier", label: "Calendrier", shortLabel: "Calendrier", icon: "calendar" },
  { href: "/semaine", label: "Ma semaine", shortLabel: "Semaine", icon: "week" },
  { href: "/rappels", label: "Rappels", shortLabel: "Rappels", icon: "bell" },
];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
