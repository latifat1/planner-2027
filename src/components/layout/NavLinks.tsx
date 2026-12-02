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

/** Vertical links for the desktop sidebar. */
export function SidebarLinks() {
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
              className={`flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-sand text-clay-dark"
                  : "text-stone hover:bg-sand/60 hover:text-ink"
              }`}
            >
              <Icon className={active ? "text-clay" : ""} />
              {item.label}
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
                active ? "text-clay-dark" : "text-stone hover:text-ink"
              }`}
            >
              <Icon width={22} height={22} className={active ? "text-clay" : ""} />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
