import type { Metadata } from "next";
import { PreviewAccessGate } from "@/preview/preview-access-gate";
import { PreviewBanner } from "@/preview/preview-banner";
import RootLayout from "./layout";

export const metadata: Metadata = {
  title: "SC Org Tools — Preview",
  description:
    "Static preview of SC Org Tools: mining tracker, craft planner, faction rep, and mission catalog. Data stays in your browser.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

export default function PreviewLayout(props: LayoutProps<"/">) {
  return (
    <RootLayout {...props}>
      <PreviewAccessGate>
        <PreviewBanner />
        {props.children}
      </PreviewAccessGate>
    </RootLayout>
  );
}
