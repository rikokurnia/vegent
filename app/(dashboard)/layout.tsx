import type { ReactNode } from "react";
import { DashboardAmbient } from "@/components/dashboard/dashboard-ambient";
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar";
import styles from "@/components/dashboard/dashboard.module.css";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <DashboardAmbient />
      <DashboardSidebar />
      <main className={styles.main} id="dashboard-content">{children}</main>
    </div>
  );
}
