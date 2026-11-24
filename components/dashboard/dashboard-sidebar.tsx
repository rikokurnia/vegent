"use client";

import { Layers3, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { VegentMark } from "./vegent-mark";
import styles from "./dashboard.module.css";

const destinations = [
  { href: "/agent", label: "Agent", icon: UserRound },
  { href: "/batch", label: "Batches", icon: Layers3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function DashboardSidebar() {
  const pathname = usePathname();

  return (
    <aside className={styles.sidebar}>
      <div className={styles.emblem}>
        <VegentMark />
      </div>
      <nav className={styles.nav} aria-label="Dashboard">
        {destinations.map(({ href, label, icon: Icon }) => {
          const selected = pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              className={styles.navLink}
              aria-current={selected ? "page" : undefined}
            >
              <Icon size={21} strokeWidth={1.9} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
