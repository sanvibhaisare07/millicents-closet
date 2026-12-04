import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Millicent’s Closet — Y2K Dress-Up Studio",
  description: "A retro Paint dress-up studio with Millicent, your wardrobe-powered style bestie.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
