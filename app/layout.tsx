import type { Metadata } from "next";
import Header from "@/components/studio/Header";
import { WardrobeProvider } from "@/components/studio/WardrobeProvider";
import "./globals.css";
import "./closet.css";

export const metadata: Metadata = {
  title: "Millicent’s Closet",
  description: "A personal wardrobe and outfit studio.",
  icons: { icon: "/studio-mark.png" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="fashion-closet antialiased">
        <Header />
        <WardrobeProvider>
          <main id="main-content">{children}</main>
        </WardrobeProvider>
      </body>
    </html>
  );
}
