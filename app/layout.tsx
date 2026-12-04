import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Millicent’s Closet — Your Personal Style Studio",
  description:
    "Discover fresh outfit ideas from your own wardrobe in Millicent’s Closet.",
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
