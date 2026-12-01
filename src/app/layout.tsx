import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "@fontsource-variable/baloo-bhaijaan-2";
import "./globals.css";

export const metadata: Metadata = {
  title: "Khatamku — Khatam Qur’an adalah perjalanan, bukan perlombaan",
  description: "Khatam Qur’an tracker yang membantu kamu merencanakan perjalanan khatam sesuai kemampuanmu.",
  // Icons come from the file conventions: app/favicon.ico, app/icon.png, app/apple-icon.png and app/manifest.ts
  appleWebApp: { capable: true, title: "Khatamku", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#232323",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-text-dark"
        >
          Lewati ke konten
        </a>
        {children}
      </body>
    </html>
  );
}
