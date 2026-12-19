import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { AppUpdateToast } from "@/components/app-update-toast";
import { NoticeToastProvider } from "@/components/notice-toast";
import { BetaAccessGate } from "@/components/beta-access-gate";
import { BetaBanner } from "@/components/beta-banner";
import { GameVersionChrome } from "@/components/game-version-chrome";
import { SiteFooter } from "@/components/site-footer";
import { ThemeProvider } from "@/components/theme-provider";
import { assetPath } from "@/lib/asset-path";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "SC Org Tools",
  description:
    "Star Citizen organization tools. Track mined material quality, quantity, and haul sessions.",
  // File conventions also emit favicon.ico / icon.png / apple-icon.png from src/app/.
  // Explicit icons cover PWA/manifest sizes served from public/.
  // assetPath prefixes NEXT_PUBLIC_BASE_PATH (required on /beta — Next does not
  // rewrite leading-slash metadata icon URLs the way Link does).
  icons: {
    icon: [
      { url: assetPath("/favicon.ico"), sizes: "any" },
      { url: assetPath("/favicon-32x32.png"), type: "image/png", sizes: "32x32" },
      { url: assetPath("/icon-192.png"), type: "image/png", sizes: "192x192" },
      { url: assetPath("/icon-512.png"), type: "image/png", sizes: "512x512" },
    ],
    apple: [
      {
        url: assetPath("/apple-touch-icon.png"),
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  manifest: assetPath("/site.webmanifest"),
};

const themeBootScript = `(function(){try{var t=localStorage.getItem('sc-org-theme');var m=t==='light'?'light':'dark';var r=document.documentElement;r.dataset.theme=m;r.style.colorScheme=m;var meta=document.querySelector('meta[name="color-scheme"]');if(meta)meta.setAttribute('content',m==='dark'?'dark light':'light dark');}catch(e){document.documentElement.dataset.theme='dark';document.documentElement.style.colorScheme='dark';}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      data-scroll-behavior="smooth"
      style={{ colorScheme: "dark" }}
      className={`${outfit.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="dark light" />
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <NoticeToastProvider>
            <BetaBanner />
            <div className="app-viewport" id="app-viewport" data-testid="app-viewport">
              <GameVersionChrome placement="banner" />
              <AppUpdateToast />
              <div className="site-main">
                <BetaAccessGate>{children}</BetaAccessGate>
              </div>
              <SiteFooter />
            </div>
          </NoticeToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
