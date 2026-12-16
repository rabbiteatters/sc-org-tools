"use client";

import { useMemo, useState } from "react";
import { OrgHubMembers } from "@/components/org-hub-members";
import type { OrgHubMemberRow } from "@/components/views/org-hub-view";
import type { RsiOrgPage } from "@/lib/rsi/parse";

type MainTab = "details" | "members";
type DetailTab = "description" | "history" | "manifesto" | "charter";

type DetailTabDef = {
  id: DetailTab;
  label: string;
  text: string;
  testId: string;
};

/** Main Details / Members tabs, with RSI-style sub-tabs under Details. */
export function OrgHubTabs({
  rsiPage,
  rsiError,
  members,
  membersTotal,
  ranks,
  rankLevels,
}: {
  rsiPage: RsiOrgPage | null;
  rsiError: string | null;
  members: OrgHubMemberRow[];
  membersTotal: number | null;
  ranks: string[];
  rankLevels: Record<string, number>;
}) {
  const detailTabs = useMemo(() => {
    const tabs: DetailTabDef[] = [];
    if (rsiPage?.introText) {
      tabs.push({
        id: "description",
        label: "Description",
        text: rsiPage.introText,
        testId: "org-hub-intro",
      });
    }
    if (rsiPage?.historyText) {
      tabs.push({
        id: "history",
        label: "History",
        text: rsiPage.historyText,
        testId: "org-hub-history",
      });
    }
    if (rsiPage?.manifestoText) {
      tabs.push({
        id: "manifesto",
        label: "Manifesto",
        text: rsiPage.manifestoText,
        testId: "org-hub-manifesto",
      });
    }
    if (rsiPage?.charterText) {
      tabs.push({
        id: "charter",
        label: "Charter",
        text: rsiPage.charterText,
        testId: "org-hub-charter",
      });
    }
    return tabs;
  }, [rsiPage]);

  const [mainTab, setMainTab] = useState<MainTab>("details");
  const [detailTab, setDetailTab] = useState<DetailTab | null>(null);

  const resolvedDetailId =
    detailTab && detailTabs.some((tab) => tab.id === detailTab)
      ? detailTab
      : (detailTabs[0]?.id ?? null);
  const activeDetail =
    detailTabs.find((tab) => tab.id === resolvedDetailId) ?? detailTabs[0] ?? null;

  return (
    <div className="org-hub-tabs" data-testid="org-hub-tabs">
      <div className="tabs org-hub-main-tabs" role="tablist" aria-label="Organisation sections">
        <button
          type="button"
          role="tab"
          id="org-hub-tab-details"
          aria-controls="org-hub-panel-details"
          aria-selected={mainTab === "details"}
          className={mainTab === "details" ? "tab active" : "tab"}
          data-testid="org-hub-tab-details"
          onClick={() => setMainTab("details")}
        >
          Details
        </button>
        <button
          type="button"
          role="tab"
          id="org-hub-tab-members"
          aria-controls="org-hub-panel-members"
          aria-selected={mainTab === "members"}
          className={mainTab === "members" ? "tab active" : "tab"}
          data-testid="org-hub-tab-members"
          onClick={() => setMainTab("members")}
        >
          Members
          {membersTotal != null || members.length
            ? ` · ${(membersTotal ?? members.length).toLocaleString("en-GB")}`
            : ""}
        </button>
      </div>

      <div
        id="org-hub-panel-details"
        role="tabpanel"
        aria-labelledby="org-hub-tab-details"
        hidden={mainTab !== "details"}
        className="org-hub-tab-panel"
        data-testid="org-hub-panel-details"
      >
        {rsiError ? (
          <p className="form-hint" role="status" data-testid="org-hub-rsi-error">
            {rsiError}
          </p>
        ) : null}

        {detailTabs.length === 0 ? (
          <p className="form-hint" data-testid="org-hub-details-empty">
            No public RSI description, history, manifesto, or charter for this org yet.
          </p>
        ) : (
          <>
            <div
              className="tabs org-hub-detail-tabs"
              role="tablist"
              aria-label="Organisation details"
            >
              {detailTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`org-hub-detail-tab-${tab.id}`}
                  aria-controls={`org-hub-detail-panel-${tab.id}`}
                  aria-selected={activeDetail?.id === tab.id}
                  className={activeDetail?.id === tab.id ? "tab active" : "tab"}
                  data-testid={`org-hub-detail-tab-${tab.id}`}
                  onClick={() => setDetailTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {detailTabs.map((tab) => {
              const active = activeDetail?.id === tab.id;
              return (
                <div
                  key={tab.id}
                  id={`org-hub-detail-panel-${tab.id}`}
                  role="tabpanel"
                  aria-labelledby={`org-hub-detail-tab-${tab.id}`}
                  hidden={!active}
                  className="org-hub-blurb org-hub-detail-panel"
                  data-testid={tab.testId}
                >
                  <p>{tab.text}</p>
                </div>
              );
            })}
          </>
        )}
      </div>

      <div
        id="org-hub-panel-members"
        role="tabpanel"
        aria-labelledby="org-hub-tab-members"
        hidden={mainTab !== "members"}
        className="org-hub-tab-panel"
        data-testid="org-hub-panel-members"
      >
        <OrgHubMembers
          members={members}
          membersTotal={membersTotal}
          ranks={ranks}
          rankLevels={rankLevels}
        />
      </div>
    </div>
  );
}
