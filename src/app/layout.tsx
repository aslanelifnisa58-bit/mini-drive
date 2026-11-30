import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Drive",
  description: "BTÖ-303 Mini Drive — bulut dosya yönetim sistemi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
