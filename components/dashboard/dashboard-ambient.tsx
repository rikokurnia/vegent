"use client";

import { useDashboardPreferences } from "./preferences";
import styles from "./dashboard.module.css";

export function DashboardAmbient() {
  const { motion } = useDashboardPreferences();
  return <div className={styles.ambient} data-motion={motion ? "on" : "off"} aria-hidden="true" />;
}
