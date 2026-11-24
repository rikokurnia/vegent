import Image from "next/image";
import styles from "./dashboard.module.css";

export function VegentMark({ className }: { className?: string }) {
  return (
    <span className={`${styles.mark} ${className ?? ""}`} aria-hidden="true">
      <Image src="/vegent/vegent-logo.png" alt="" fill unoptimized />
    </span>
  );
}
