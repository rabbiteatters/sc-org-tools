"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type {
  Crewmate,
  CrewmateReputation,
} from "@/lib/faction-types";
import {
  blueprintMaterialNeeds,
  blueprintUnlockCrewEligibility,
  canCraftFromNeeds,
  missionCrewEligibility,
} from "@/lib/scmdb-eligibility";
import type {
  CrewMissionEligibility,
  ScmdbBlueprint,
  ScmdbCatalogPayload,
  ScmdbMission,
} from "@/lib/scmdb-types";

type Tab = "missions" | "blueprints";

const PAGE_SIZE = 80;

type ScmdbBrowserProps = {
  catalog: ScmdbCatalogPayload;
  crewmates: Crewmate[];
  reputations: CrewmateReputation[];
  availableByMaterial: Record<string, number>;
};

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function crewLabel(row: CrewMissionEligibility): string {
  return row.callsign
    ? `${row.crewmateName} (${row.callsign})`
    : row.crewmateName;
}

function statusClass(status: CrewMissionEligibility["status"]): string {
  switch (status) {
    case "eligible":
      return "scmdb-status-ok";
    case "short":
      return "scmdb-status-short";
    case "no_standing":
      return "scmdb-status-missing";
    default:
      return "scmdb-status-unknown";
  }
}

export function ScmdbBrowser({
  catalog,
  crewmates,
  reputations,
  availableByMaterial,
}: ScmdbBrowserProps) {
  const [tab, setTab] = useState<Tab>("missions");
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [giverFilter, setGiverFilter] = useState("");
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(
    null,
  );
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string | null>(
    null,
  );
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const missionById = useMemo(() => {
    const map = new Map<string, ScmdbMission>();
    for (const mission of catalog.missions) map.set(mission.id, mission);
    return map;
  }, [catalog.missions]);

  const blueprintById = useMemo(() => {
    const map = new Map<string, ScmdbBlueprint>();
    for (const bp of catalog.blueprints) map.set(bp.id, bp);
    return map;
  }, [catalog.blueprints]);

  const filteredMissions = useMemo(() => {
    return catalog.missions.filter((mission) => {
      if (kindFilter && mission.kind !== kindFilter) return false;
      if (giverFilter && mission.missionGiver !== giverFilter) return false;
      if (linkedOnly && mission.relatedBlueprints.length === 0) return false;
      if (!deferredQuery) return true;
      const hay = [
        mission.title,
        mission.missionGiver,
        mission.factionName,
        mission.kind,
        mission.rewardScope,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(deferredQuery);
    });
  }, [catalog.missions, kindFilter, giverFilter, linkedOnly, deferredQuery]);

  const filteredBlueprints = useMemo(() => {
    return catalog.blueprints.filter((bp) => {
      if (linkedOnly && bp.relatedMissions.length === 0) return false;
      if (!deferredQuery) return true;
      const hay = [
        bp.name,
        bp.typeLabel,
        bp.description,
        ...bp.materials.map((mat) => mat.materialName),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(deferredQuery);
    });
  }, [catalog.blueprints, linkedOnly, deferredQuery]);

  const listItems =
    tab === "missions" ? filteredMissions : filteredBlueprints;
  const visibleItems = listItems.slice(0, visibleCount);

  const selectedMission =
    selectedMissionId != null
      ? (missionById.get(selectedMissionId) ?? null)
      : null;
  const selectedBlueprint =
    selectedBlueprintId != null
      ? (blueprintById.get(selectedBlueprintId) ?? null)
      : null;

  const missionCrew = useMemo(
    () =>
      selectedMission
        ? missionCrewEligibility(selectedMission, crewmates, reputations)
        : [],
    [selectedMission, crewmates, reputations],
  );

  const blueprintNeeds = useMemo(
    () =>
      selectedBlueprint
        ? blueprintMaterialNeeds(
            selectedBlueprint.materials,
            availableByMaterial,
            1,
          )
        : [],
    [selectedBlueprint, availableByMaterial],
  );

  const orgCanCraft = canCraftFromNeeds(blueprintNeeds);

  const unlockInfo = useMemo(() => {
    if (!selectedBlueprint) return null;
    const related = selectedBlueprint.relatedMissions
      .map((ref) => missionById.get(ref.id))
      .filter((row): row is ScmdbMission => Boolean(row));
    return blueprintUnlockCrewEligibility(
      selectedBlueprint,
      related,
      crewmates,
      reputations,
    );
  }, [selectedBlueprint, missionById, crewmates, reputations]);

  function selectMission(id: string) {
    setSelectedMissionId(id);
    setSelectedBlueprintId(null);
    setTab("missions");
  }

  function selectBlueprint(id: string) {
    setSelectedBlueprintId(id);
    setSelectedMissionId(null);
    setTab("blueprints");
  }

  function switchTab(next: Tab) {
    setTab(next);
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <div className="scmdb-browser">
      <p
        className={`catalog-status catalog-status-${catalog.source}`}
        role="status"
      >
        SCMDB catalog · {catalog.source} · {catalog.counts.missions} missions ·{" "}
        {catalog.counts.blueprints} blueprints · {catalog.counts.linkedPairs}{" "}
        links
        {catalog.fetchedAt
          ? ` · fetched ${new Date(catalog.fetchedAt).toLocaleString()}`
          : ""}
        . {catalog.statusMessage}
      </p>

      <div className="scmdb-toolbar">
        <div className="scmdb-tabs" role="tablist" aria-label="Catalog type">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "missions"}
            className={
              tab === "missions" ? "scmdb-tab active" : "scmdb-tab"
            }
            onClick={() => switchTab("missions")}
          >
            Missions ({filteredMissions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "blueprints"}
            className={
              tab === "blueprints" ? "scmdb-tab active" : "scmdb-tab"
            }
            onClick={() => switchTab("blueprints")}
          >
            Blueprints ({filteredBlueprints.length})
          </button>
        </div>

        <div className="form-grid scmdb-filters">
          <label className="field field-span">
            <span>Search</span>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder={
                tab === "missions"
                  ? "Title, giver, faction, kind…"
                  : "Name, type, material…"
              }
            />
          </label>
          {tab === "missions" ? (
            <>
              <label className="field">
                <span>Kind</span>
                <select
                  value={kindFilter}
                  onChange={(event) => {
                    setKindFilter(event.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  <option value="">All kinds</option>
                  {catalog.kinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Mission giver</span>
                <select
                  value={giverFilter}
                  onChange={(event) => {
                    setGiverFilter(event.target.value);
                    setVisibleCount(PAGE_SIZE);
                  }}
                >
                  <option value="">All givers</option>
                  {catalog.givers.map((giver) => (
                    <option key={giver} value={giver}>
                      {giver}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : null}
          <label className="field field-span scmdb-check">
            <input
              type="checkbox"
              checked={linkedOnly}
              onChange={(event) => {
                setLinkedOnly(event.target.checked);
                setVisibleCount(PAGE_SIZE);
              }}
            />
            <span>
              {tab === "missions"
                ? "Only missions with related blueprints"
                : "Only blueprints with related missions"}
            </span>
          </label>
        </div>
      </div>

      <div className="scmdb-layout">
        <div className="scmdb-list" role="listbox" aria-label={tab}>
          {visibleItems.length === 0 ? (
            <p className="empty-state">No rows match these filters.</p>
          ) : tab === "missions" ? (
            (visibleItems as ScmdbMission[]).map((mission) => (
              <button
                key={mission.id}
                type="button"
                role="option"
                aria-selected={selectedMissionId === mission.id}
                className={
                  selectedMissionId === mission.id
                    ? "scmdb-row active"
                    : "scmdb-row"
                }
                onClick={() => selectMission(mission.id)}
              >
                <span className="scmdb-row-title">{mission.title}</span>
                <span className="scmdb-row-meta">
                  {mission.kind}
                  {mission.missionGiver ? ` · ${mission.missionGiver}` : ""}
                  {mission.relatedBlueprints.length
                    ? ` · ${mission.relatedBlueprints.length} BP`
                    : ""}
                </span>
              </button>
            ))
          ) : (
            (visibleItems as ScmdbBlueprint[]).map((bp) => (
              <button
                key={bp.id}
                type="button"
                role="option"
                aria-selected={selectedBlueprintId === bp.id}
                className={
                  selectedBlueprintId === bp.id
                    ? "scmdb-row active"
                    : "scmdb-row"
                }
                onClick={() => selectBlueprint(bp.id)}
              >
                <span className="scmdb-row-title">{bp.name}</span>
                <span className="scmdb-row-meta">
                  {bp.typeLabel ?? bp.kind}
                  {bp.materials.length
                    ? ` · ${bp.materials.length} mats`
                    : ""}
                  {bp.relatedMissions.length
                    ? ` · ${bp.relatedMissions.length} missions`
                    : ""}
                </span>
              </button>
            ))
          )}

          {listItems.length > visibleCount ? (
            <button
              type="button"
              className="btn-ghost scmdb-more"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              Show more ({listItems.length - visibleCount} remaining)
            </button>
          ) : null}
        </div>

        <div className="scmdb-detail" aria-live="polite">
          {selectedMission ? (
            <MissionDetail
              mission={selectedMission}
              crew={missionCrew}
              crewmatesEmpty={crewmates.length === 0}
              onSelectBlueprint={selectBlueprint}
            />
          ) : selectedBlueprint ? (
            <BlueprintDetail
              blueprint={selectedBlueprint}
              needs={blueprintNeeds}
              orgCanCraft={orgCanCraft}
              unlockInfo={unlockInfo}
              crewmatesEmpty={crewmates.length === 0}
              onSelectMission={selectMission}
            />
          ) : (
            <p className="empty-state">
              Select a mission or blueprint to see details, related links, and
              crew / inventory readiness.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function MissionDetail({
  mission,
  crew,
  crewmatesEmpty,
  onSelectBlueprint,
}: {
  mission: ScmdbMission;
  crew: CrewMissionEligibility[];
  crewmatesEmpty: boolean;
  onSelectBlueprint: (id: string) => void;
}) {
  const eligible = crew.filter((row) => row.status === "eligible");
  const short = crew.filter((row) => row.status === "short");
  const missing = crew.filter((row) => row.status === "no_standing");
  const unknown = crew.filter((row) => row.status === "unknown");

  return (
    <div className="scmdb-detail-inner">
      <h3>{mission.title}</h3>
      <p className="scmdb-detail-lead">
        {mission.kind}
        {mission.missionGiver ? ` · Giver ${mission.missionGiver}` : ""}
        {mission.factionName ? ` · ${mission.factionName}` : ""}
        {mission.illegal ? " · Illegal" : ""}
      </p>

      <dl className="scmdb-facts">
        <div>
          <dt>Rep requirement</dt>
          <dd>
            {mission.repRequirementUnknown
              ? "Unknown / not published on Wiki"
              : mission.minRep != null
                ? `${Math.round(mission.minRep)}${
                    mission.minStandingName
                      ? ` (${mission.minStandingName})`
                      : ""
                  }`
                : "None listed"}
          </dd>
        </div>
        <div>
          <dt>Reward scope</dt>
          <dd>{mission.rewardScope ?? "—"}</dd>
        </div>
        <div>
          <dt>Flags</dt>
          <dd>
            {[
              mission.hasHauling ? "Hauling" : null,
              mission.hasCombat ? "Combat" : null,
              mission.hasBlueprints ? "Blueprint rewards" : null,
            ]
              .filter(Boolean)
              .join(" · ") || "—"}
          </dd>
        </div>
      </dl>

      {mission.description ? (
        <p className="scmdb-description">
          {mission.description.length > 420
            ? `${mission.description.slice(0, 420)}…`
            : mission.description}
        </p>
      ) : null}

      <h4>Crew who can run this</h4>
      {crewmatesEmpty ? (
        <p className="empty-state compact">
          No crewmates on the roster yet — add them on{" "}
          <a href="/rep">Faction rep</a>.
        </p>
      ) : mission.repRequirementUnknown ? (
        <p className="empty-state compact">
          Reputation gate is unknown for this mission. Logged standings for{" "}
          {mission.factionName ?? "the linked faction"} cannot confirm
          eligibility.
        </p>
      ) : !mission.factionId ? (
        <p className="empty-state compact">
          No faction is linked on Wiki for this mission, so crew eligibility
          cannot be scored from `/rep`.
        </p>
      ) : (
        <>
          <p className="panel-lead" style={{ marginBottom: "0.75rem" }}>
            {eligible.length} eligible · {short.length} short ·{" "}
            {missing.length} no standing · {unknown.length} unknown
          </p>
          <ul className="summary-table">
            {crew.map((row) => (
              <li key={row.crewmateId}>
                <span className="summary-name">
                  {crewLabel(row)}{" "}
                  <span className={`scmdb-pill ${statusClass(row.status)}`}>
                    {row.status.replace("_", " ")}
                  </span>
                </span>
                <span className="summary-stat">
                  {row.repValue != null
                    ? `Rep ${Math.round(row.repValue)}`
                    : "No rep row"}
                  {row.standingLabel ? ` · ${row.standingLabel}` : ""}
                  {" · "}
                  {row.note}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>Related blueprints</h4>
      {mission.relatedBlueprints.length === 0 ? (
        <p className="empty-state compact">
          No blueprint rewards / unlocks linked on the Wiki list for this
          mission.
        </p>
      ) : (
        <ul className="scmdb-related">
          {mission.relatedBlueprints.map((ref) => (
            <li key={ref.id}>
              <button
                type="button"
                className="scmdb-link-btn"
                onClick={() => onSelectBlueprint(ref.id)}
              >
                {ref.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {mission.webUrl ? (
        <p className="scmdb-external">
          <a href={mission.webUrl} target="_blank" rel="noreferrer">
            Open on Star Citizen Wiki
          </a>
        </p>
      ) : null}
    </div>
  );
}

function BlueprintDetail({
  blueprint,
  needs,
  orgCanCraft,
  unlockInfo,
  crewmatesEmpty,
  onSelectMission,
}: {
  blueprint: ScmdbBlueprint;
  needs: ReturnType<typeof blueprintMaterialNeeds>;
  orgCanCraft: boolean;
  unlockInfo: ReturnType<typeof blueprintUnlockCrewEligibility> | null;
  crewmatesEmpty: boolean;
  onSelectMission: (id: string) => void;
}) {
  return (
    <div className="scmdb-detail-inner">
      <h3>{blueprint.name}</h3>
      <p className="scmdb-detail-lead">
        {blueprint.typeLabel ?? blueprint.kind}
        {blueprint.craftTimeLabel ? ` · ${blueprint.craftTimeLabel}` : ""}
        {blueprint.availableByDefault ? " · Available by default" : ""}
      </p>

      <h4>Materials (org inventory)</h4>
      <p className="panel-lead" style={{ marginBottom: "0.75rem" }}>
        {orgCanCraft
          ? "Org stock covers one craft."
          : needs.length === 0
            ? "No materials listed."
            : "Org stock is short for one craft."}{" "}
        Inventory is shared — same math as `/craft`.
      </p>
      {needs.length === 0 ? (
        <p className="empty-state compact">No ingredient rows.</p>
      ) : (
        <div className="needs-table-wrap">
          <table className="needs-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Needed</th>
                <th>Available</th>
                <th>Missing</th>
              </tr>
            </thead>
            <tbody>
              {needs.map((row) => (
                <tr key={row.materialName}>
                  <td>{row.materialName}</td>
                  <td>{formatQty(row.needed)}</td>
                  <td>{formatQty(row.available)}</td>
                  <td className={row.missing > 0 ? "missing" : "ok"}>
                    {formatQty(row.missing)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h4>Unlock / rep gates</h4>
      {unlockInfo?.mode === "default" ? (
        <p className="empty-state compact">
          Marked available by default — no unlock mission gate in Wiki data.
        </p>
      ) : unlockInfo?.mode === "unknown" ? (
        <p className="empty-state compact">
          Unlock requirements unknown
          {blueprint.unlockingMissionsCount > 0
            ? ` (Wiki reports ${blueprint.unlockingMissionsCount} unlocking mission${
                blueprint.unlockingMissionsCount === 1 ? "" : "s"
              }, but none are linked in the cached mission index)`
            : ""}
          .
        </p>
      ) : crewmatesEmpty ? (
        <p className="empty-state compact">
          No crewmates yet — add roster + rep on <a href="/rep">Faction rep</a>{" "}
          to score unlock gates.
        </p>
      ) : (
        <>
          <p className="panel-lead" style={{ marginBottom: "0.75rem" }}>
            Crew scored against related unlocking missions from `/rep`.
          </p>
          <ul className="summary-table">
            {(unlockInfo?.anyEligible ?? []).map((row) => (
              <li key={row.crewmateId}>
                <span className="summary-name">
                  {crewLabel(row)}{" "}
                  <span className={`scmdb-pill ${statusClass(row.status)}`}>
                    {row.status.replace("_", " ")}
                  </span>
                </span>
                <span className="summary-stat">{row.note}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>Related missions</h4>
      {blueprint.relatedMissions.length === 0 ? (
        <p className="empty-state compact">
          No missions currently link to this blueprint in the catalog index.
        </p>
      ) : (
        <ul className="scmdb-related">
          {blueprint.relatedMissions.map((ref) => (
            <li key={ref.id}>
              <button
                type="button"
                className="scmdb-link-btn"
                onClick={() => onSelectMission(ref.id)}
              >
                {ref.name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {blueprint.webUrl ? (
        <p className="scmdb-external">
          <a href={blueprint.webUrl} target="_blank" rel="noreferrer">
            Open on Star Citizen Wiki
          </a>
        </p>
      ) : null}
    </div>
  );
}
