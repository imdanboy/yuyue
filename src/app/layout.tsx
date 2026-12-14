import type { Metadata } from "next";
import Link from "next/link";
import { PwaRegistration } from "@/app/pwa-registration";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "yuyue — 수업 예약",
    template: "%s | yuyue",
  },
  description: "초대받은 수강생을 위한 중국어 수업 예약",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "yuyue",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>
        <PwaRegistration />
        <div className="app-frame">
          <header className="site-header">
            <Link className="brand" href="/" aria-label="yuyue 홈">
              <span className="brand-mark" aria-hidden="true">约</span>
              <span>yuyue</span>
            </Link>
            <span className="header-note">중국어 수업 예약</span>
          </header>
          <main>{children}</main>
          <footer className="site-footer">차분하게 배우고, 편하게 예약하세요.</footer>
        </div>
      </body>
    </html>
  );
}
