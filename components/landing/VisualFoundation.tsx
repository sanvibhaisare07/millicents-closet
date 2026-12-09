import Image from "next/image";
import styles from "./VisualFoundation.module.css";

export default function VisualFoundation() {
  return (
    <main className={styles.scene} aria-label="Millicent's Closet">
      <div className={styles.background} aria-hidden="true" />
      <Image
        className={styles.doll}
        src="/images/base-doll.png"
        alt="Millicent, the base fashion doll"
        width={864}
        height={1152}
        priority
        draggable={false}
      />
    </main>
  );
}
