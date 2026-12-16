import type { Metadata } from "next";
import { PreviewAccessGate } from "@/preview/preview-access-gate";
import { PreviewBanner } from "@/preview/preview-banner";
import RootLayout from "./layout";

export const metadata: Metadata = {
  title: "SC Org Tools — Preview",
  description:
    "Static preview of SC Org Tools: mining tracker, craft planner, faction rep, and mission catalog. Data stays in your browser.",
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
