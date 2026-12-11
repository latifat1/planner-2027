"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellIcon,
  CalendarIcon,
  CompassIcon,
  HomeIcon,
  WeekIcon,
} from "@/components/icons";
import { NAV_ITEMS, isActive, type NavIconName } from "./nav";

const ICONS: Record<NavIconName, typeof HomeIcon> = {
  home: HomeIcon,
  compass: CompassIcon,
  calendar: CalendarIcon,
  week: WeekIcon,
  bell: BellIcon,
};

/** Vertical links: icons only in the rail (compact), icon + label in the drawer. */
export function SidebarLinks({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              // Rail: icon only → tooltip + accessible name.
              title={compact ? item.label : undefined}
              aria-label={compact ? item.label : undefined}
              className={`flex items-center gap-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                compact ? "justify-center rounded-field px-0" : "rounded-full px-4"
              } ${
                active
                  ? "bg-surface-muted text-accent-text"
                  : "text-text-muted hover:bg-surface-muted/60 hover:text-text"
              }`}
            >
              <Icon className={`shrink-0 ${active ? "text-accent" : ""}`} />
              {!compact && <span>{item.label}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Horizontal tab bar for mobile/tablet. */
export function BottomNavLinks() {
  const pathname = usePathname();
  return (
    <ul className="grid grid-cols-5">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 px-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors ${
                active ? "text-accent-text" : "text-text-muted hover:text-text"
              }`}
            >
              <Icon width={22} height={22} className={active ? "text-accent" : ""} />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
