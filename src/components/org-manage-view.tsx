"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  initOrgAction,
  saveOrgLocationsAction,
  saveRankPermissionsAction,
  type ActionResult,
} from "@/app/account-actions";
import { PageHeader } from "@/components/page-header";
import { Panel } from "@/components/panel";
import { OrgHomeManagePanel } from "@/components/org-home-manage";
import { RankDisplay } from "@/components/rank-display";
import { SiteNav } from "@/components/site-nav";
import { ViewScopeTitle } from "@/components/view-scope-title";
import type { AccountView } from "@/lib/auth/account-types";
import type { OrgAnnouncement } from "@/lib/auth/org-announcements";
import type { RankPermissionRow } from "@/lib/auth/org-permissions";
import { orgManagePath, orgPath, paths } from "@/lib/app-paths";
import { notifyAuthChanged } from "@/lib/auth/session-events";
import type { HomeLayout } from "@/lib/home-widgets";
import { REFINERIES } from "@/lib/refinery";
import { useRouter } from "@/lib/use-router";

type LocationOption = { name: string };

function useManageAction(onDone?: () => void) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  function run(task: () => Promise<ActionResult>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage(
        result.ok ? { kind: "ok", text: result.notice } : { kind: "error", text: result.error },
      );
      notifyAuthChanged();
      onDone?.();
      router.refresh();
    });
  }
  return { pending, message, run };
}

function RankPermissionsEditor({
  orgSid,
  ranks,
  rankLevels = {},
  canEdit,
  pending,
  onSave,
}: {
  orgSid: string;
  ranks: RankPermissionRow[];
  rankLevels?: Record<string, number>;
  canEdit: boolean;
  pending: boolean;
  onSave: (ranks: RankPermissionRow[]) => void;
}) {
  const [rows, setRows] = useState(ranks);
  useEffect(() => {
    setRows(ranks);
  }, [ranks]);

  if (!ranks.length) return null;
  const rankNames = ranks.map((row) => row.rank);

  return (
    <div className="account-ranks" data-testid="rank-permissions">
      <h3 className="account-orgs-title">Rank permissions</h3>
      <p className="form-hint">
        Settings apply only to <strong>{orgSid}</strong>. The highest two ranks (and the app
        owner) can edit. At least one rank must keep “manage ranks”. Every RSI rank is listed,
        including titles with no public members.
      </p>
      <div className="account-rank-table-wrap">
        <table className="account-rank-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Storage</th>
              <th>Crafts</th>
              <th>Rep</th>
              <th>Members</th>
              <th>Manage ranks</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.rank} data-testid={`rank-row-${row.rank}`}>
                <td>
                  <RankDisplay
                    rank={row.rank}
                    allRanks={rankNames}
                    rankLevel={row.rankLevel}
                    rankLevels={rankLevels}
                  />
                </td>
                {(
                  [
                    ["canManageStorage", "Storage"],
                    ["canManageCrafts", "Crafts"],
                    ["canManageRep", "Rep"],
                    ["canViewMembers", "Members"],
                    ["canManageRanks", "Manage ranks"],
                  ] as const
                ).map(([key]) => (
                  <td key={key}>
                    <label className="account-rank-check">
                      <input
                        type="checkbox"
                        checked={row[key]}
                        disabled={pending || !canEdit}
                        onChange={() => {
                          if (!canEdit) return;
                          setRows((prev) =>
                            prev.map((item) =>
                              item.rank === row.rank ? { ...item, [key]: !item[key] } : item,
                            ),
                          );
                        }}
                        aria-label={`${row.rank} ${key}`}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canEdit ? (
        <div className="form-actions">
          <button
            type="button"
            className="btn-secondary"
            data-testid="save-rank-permissions"
            disabled={pending}
            onClick={() => onSave(rows)}
          >
            {pending ? "Saving…" : "Save rank permissions"}
          </button>
        </div>
      ) : (
        <p className="form-hint">You can view these settings but only the top two ranks may edit.</p>
      )}
    </div>
  );
}

/** Per-org manage: locations + ranks for this SID only (not a multi-org picker). */
export function OrgManageView({
  orgSid,
  orgName,
  account,
  configured,
  homeLocation,
  defaultRefineryLocation,
  locations,
  canEdit,
  canEditHomepage = false,
  canInit = false,
  rankLevels = {},
  homeLayout,
  announcements = [],
}: {
  orgSid: string;
  orgName: string | null;
  account: AccountView;
  configured: boolean;
  homeLocation: string | null;
  defaultRefineryLocation: string | null;
  locations: LocationOption[];
  canEdit: boolean;
  /** Homepage default + announcements (ranks 4–5 stars / top-two / owner). */
  canEditHomepage?: boolean;
  /** First-time setup — any public member of this org. */
  canInit?: boolean;
  rankLevels?: Record<string, number>;
  homeLayout: HomeLayout;
  announcements?: OrgAnnouncement[];
}) {
  const { pending, message, run } = useManageAction();
  const [home, setHome] = useState(homeLocation ?? "");
  const [refinery, setRefinery] = useState(defaultRefineryLocation ?? "");

  useEffect(() => {
    setHome(homeLocation ?? "");
    setRefinery(defaultRefineryLocation ?? "");
  }, [homeLocation, defaultRefineryLocation]);

  const title = orgName ?? orgSid;
  const rankRows = account.rankPermissions ?? [];

  return (
    <div className="app-shell" data-testid="org-manage" data-org={orgSid}>
      <SiteNav active="org" />
      <PageHeader
        title={<ViewScopeTitle title="Manage" orgSid={orgSid} orgName={title} />}
        description={`Organisation settings for ${orgSid} only — ranks, locations, homepage, and announcements.`}
        backHref={paths.org}
        backTestId="org-manage-back"
        actions={
          <Link href={orgPath(orgSid, "org")} className="btn-ghost" data-testid="org-manage-back-hub">
            Org hub
          </Link>
        }
      />

      <Panel headingId="org-manage-nav" title="This organisation" narrow>
        <dl className="account-facts" data-testid="org-manage-summary">
          <div>
            <dt>SID</dt>
            <dd>
              <strong className="account-org-sid">{orgSid}</strong>
            </dd>
          </div>
          <div>
            <dt>Your rank</dt>
            <dd>
              <RankDisplay
                rank={account.orgRank}
                allRanks={rankRows.map((row) => row.rank)}
                rankLevels={rankLevels}
                testId="org-manage-your-rank"
              />
            </dd>
          </div>
          <div>
            <dt>App status</dt>
            <dd>
              {configured ? (
                <span className="badge badge-accent">Set up</span>
              ) : (
                <span className="badge">Not set up</span>
              )}
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel
        headingId="org-manage-setup"
        title="Setup"
        description="Initialize loads the public RSI roster and rank defaults for this org."
        narrow
      >
        {!configured && canInit ? (
          <button
            type="button"
            className="btn-primary"
            data-testid="init-org"
            disabled={pending}
            onClick={() => {
              const data = new FormData();
              data.set("orgSid", orgSid);
              run(() => initOrgAction(data));
            }}
          >
            {pending ? "Working…" : `Initialize ${orgSid}`}
          </button>
        ) : !configured ? (
          <p className="form-hint">Any public member of this organisation can initialize it.</p>
        ) : (
          <p className="form-hint" data-testid="org-manage-ready">
            {orgSid} is set up. Edit ranks and locations below.
          </p>
        )}
      </Panel>

      {configured ? (
        <Panel
          headingId="org-manage-locations"
          title="Locations"
          description="Home and default refinery for this org only. More settings can land here later."
          narrow
        >
          <div className="org-manage-fields" data-testid="org-manage-locations">
            <label className="field">
              <span>Home location</span>
              <select
                value={home}
                disabled={pending || !canEdit}
                data-testid="org-home-location"
                onChange={(event) => setHome(event.target.value)}
              >
                <option value="">None</option>
                {locations.map((loc) => (
                  <option key={loc.name} value={loc.name}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Default refinery location</span>
              <select
                value={refinery}
                disabled={pending || !canEdit}
                data-testid="org-default-refinery"
                onChange={(event) => setRefinery(event.target.value)}
              >
                <option value="">None</option>
                {REFINERIES.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {canEdit ? (
            <div className="form-actions">
              <button
                type="button"
                className="btn-secondary"
                data-testid="save-org-locations"
                disabled={pending}
                onClick={() => {
                  const data = new FormData();
                  data.set("orgSid", orgSid);
                  data.set("homeLocation", home);
                  data.set("defaultRefineryLocation", refinery);
                  run(() => saveOrgLocationsAction(data));
                }}
              >
                {pending ? "Saving…" : "Save locations"}
              </button>
            </div>
          ) : (
            <p className="form-hint">View only — top two ranks or the app owner can change locations.</p>
          )}
        </Panel>
      ) : null}

      {configured ? (
        <Panel headingId="org-manage-ranks" title="Ranks" narrow>
          <RankPermissionsEditor
            orgSid={orgSid}
            ranks={rankRows}
            rankLevels={rankLevels}
            canEdit={canEdit}
            pending={pending}
            onSave={(ranks) => {
              const data = new FormData();
              data.set("orgSid", orgSid);
              data.set("ranks", JSON.stringify(ranks));
              run(() => saveRankPermissionsAction(data));
            }}
          />
        </Panel>
      ) : null}

      {configured ? (
        <Panel
          headingId="org-manage-homepage"
          title="Homepage"
          description="Default widget layout and announcements for this org’s home."
          narrow
        >
          <OrgHomeManagePanel
            orgSid={orgSid}
            canEdit={canEditHomepage}
            initialLayout={homeLayout}
            announcements={announcements}
          />
        </Panel>
      ) : null}

      {message ? (
        <p className={message.kind === "ok" ? "form-notice" : "form-error"} role="status">
          {message.text}
        </p>
      ) : null}

      <p className="form-hint">
        Managing <code>{orgManagePath(orgSid)}</code> never edits another organisation’s config.
      </p>
    </div>
  );
}
