import type { Metadata } from "next";
import { Outfit } from "next/font/google";
import { BetaAccessGate } from "@/components/beta-access-gate";
import { BetaBanner } from "@/components/beta-banner";
import { GameVersionChrome } from "@/components/game-version-chrome";
import { SiteFooter } from "@/components/site-footer";
import { ThemeProvider } from "@/components/theme-provider";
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
          <BetaBanner />
          <GameVersionChrome placement="banner" />
          <div className="site-main">
            <BetaAccessGate>{children}</BetaAccessGate>
          </div>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
