"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import logo from "@/assets/millicents-closet-assets/branding/logo.png";
import home from "@/assets/millicents-closet-assets/icons/reference-crops/home.png";
import wardrobe from "@/assets/millicents-closet-assets/icons/reference-crops/wardrobe.png";
import studio from "@/assets/millicents-closet-assets/icons/reference-crops/studio.png";
import lookbook from "@/assets/millicents-closet-assets/icons/reference-crops/lookbook.png";
import profile from "@/assets/millicents-closet-assets/icons/reference-crops/profile.png";

const pages = { Home: home, Wardrobe: wardrobe, Studio: studio, Lookbook: lookbook, Profile: profile };

export default function Header() {
  const pathname = usePathname();
  const isStudio = pathname === "/studio";
  return (
    <header className={isStudio ? "fashion-header fashion-header--studio" : "fashion-header"}>
      <Link href="/studio" className="fashion-logo">
        <Image src={logo} alt="Millicent’s Closet" preload />
      </Link>
      <nav aria-label="Main navigation">
        {Object.entries(pages).map(([label, icon]) => {
          const href = "/" + label.toLowerCase();
          return (
            <Link key={label} href={href} aria-current={pathname === href ? "page" : undefined}>
              <Image src={icon} alt="" width={20} height={20} />
              <span className={label === "Profile" && isStudio ? "studio-profile-label" : undefined}>{label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
