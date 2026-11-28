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
import {
  formatAuec,
  formatXp,
  missionSearchHaystack,
  systemsLabel,
} from "@/lib/scmdb-mission-utils";
import type {
  CrewMissionEligibility,
  ScmdbBlueprint,
  ScmdbCatalogPayload,
  ScmdbMission,
  ScmdbMissionTag,
} from "@/lib/scmdb-types";

type Tab = "missions" | "blueprints";

const PAGE_SIZE = 60;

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

function tagClass(tag: ScmdbMissionTag): string {
  switch (tag) {
    case "ILLEGAL":
      return "scmdb-chip-illegal";
    case "LOCKOUT":
      return "scmdb-chip-lockout";
    case "BOARD":
      return "scmdb-chip-board";
    case "CHAIN":
      return "scmdb-chip-chain";
    case "UNIQUE":
    case "STARTER":
      return "scmdb-chip-unique";
    case "SOLO":
      return "scmdb-chip-solo";
    default:
      return "";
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
  const [systemFilter, setSystemFilter] = useState("");
  const [tagFilter, setTagFilter] = useState<ScmdbMissionTag | "">("");
  const [blueprintOnly, setBlueprintOnly] = useState(false);
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState("");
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
    for (const mission of catalog.missions) {
      map.set(mission.id, mission);
      for (const memberId of mission.memberIds) map.set(memberId, mission);
    }
    return map;
  }, [catalog.missions]);

  const blueprintById = useMemo(() => {
    const map = new Map<string, ScmdbBlueprint>();
    for (const bp of catalog.blueprints) map.set(bp.id, bp);
    return map;
  }, [catalog.blueprints]);

  const blueprintTypes = useMemo(() => {
    return [
      ...new Set(
        catalog.blueprints
          .map((bp) => bp.typeLabel)
          .filter((value): value is string => Boolean(value)),
      ),
    ].sort((a, b) => a.localeCompare(b));
  }, [catalog.blueprints]);

  const filteredMissions = useMemo(() => {
    return catalog.missions.filter((mission) => {
      if (kindFilter && mission.kind !== kindFilter) return false;
      if (giverFilter && mission.missionGiver !== giverFilter) return false;
      if (systemFilter && !mission.systems.includes(systemFilter)) return false;
      if (tagFilter && !mission.tags.includes(tagFilter)) return false;
      if (blueprintOnly && !mission.hasBlueprints) return false;
      if (linkedOnly && mission.relatedBlueprints.length === 0) return false;
      if (!deferredQuery) return true;
      return missionSearchHaystack(mission).includes(deferredQuery);
    });
  }, [
    catalog.missions,
    kindFilter,
    giverFilter,
    systemFilter,
    tagFilter,
    blueprintOnly,
    linkedOnly,
    deferredQuery,
  ]);

  const filteredBlueprints = useMemo(() => {
    return catalog.blueprints.filter((bp) => {
      if (typeFilter && bp.typeLabel !== typeFilter) return false;
      if (linkedOnly && bp.relatedMissions.length === 0) return false;
      if (!deferredQuery) return true;
      const hay = [
        bp.name,
        bp.typeLabel,
        bp.description,
        ...bp.materials.map((mat) => mat.materialName),
        ...bp.relatedMissions.map((ref) => ref.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(deferredQuery);
    });
  }, [catalog.blueprints, linkedOnly, typeFilter, deferredQuery]);

  const listItems =
    tab === "missions" ? filteredMissions : filteredBlueprints;
  const visibleItems = listItems.slice(0, visibleCount);
  const rawMissionCount = catalog.counts.missionRows;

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

  function resetVisible() {
    setVisibleCount(PAGE_SIZE);
  }

  return (
    <div className="scmdb-browser">
      <p
        className={`catalog-status catalog-status-${catalog.source}`}
        role="status"
      >
        {tab === "missions"
          ? `${filteredMissions.length} of ${catalog.counts.missions} merged`
          : `${filteredBlueprints.length} of ${catalog.counts.blueprints}`}
        {tab === "missions" && rawMissionCount
          ? ` · ${rawMissionCount} Wiki rows`
          : ""}
        {" · "}
        {catalog.source}
        {catalog.scmdbVersion ? ` · SCMDB ${catalog.scmdbVersion}` : ""}
        {catalog.fetchedAt
          ? ` · fetched ${new Date(catalog.fetchedAt).toLocaleString()}`
          : ""}
        . {catalog.statusMessage}
      </p>
      <p className="scmdb-merge-note">
        Similar missions are merged using placeholders like [DESTINATION],
        [LOCATION], and [TARGET] when data supports it — same mental model as{" "}
        <a href="https://scmdb.net/" target="_blank" rel="noreferrer">
          SCMDB
        </a>
        . Selecting a card still shows which crewmates can run or craft it.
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
                resetVisible();
              }}
              placeholder={
                tab === "missions"
                  ? "Title, giver, faction, system, tag…"
                  : "Name, type, material, mission…"
              }
            />
          </label>
          {tab === "missions" ? (
            <>
              <label className="field">
                <span>System</span>
                <select
                  value={systemFilter}
                  onChange={(event) => {
                    setSystemFilter(event.target.value);
                    resetVisible();
                  }}
                >
                  <option value="">All systems</option>
                  {catalog.systems.map((system) => (
                    <option key={system} value={system}>
                      {system}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Type</span>
                <select
                  value={kindFilter}
                  onChange={(event) => {
                    setKindFilter(event.target.value);
                    resetVisible();
                  }}
                >
                  <option value="">All types</option>
                  {catalog.kinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Tag</span>
                <select
                  value={tagFilter}
                  onChange={(event) => {
                    setTagFilter(event.target.value as ScmdbMissionTag | "");
                    resetVisible();
                  }}
                >
                  <option value="">All tags</option>
                  {catalog.tags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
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
                    resetVisible();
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
              <label className="field field-span scmdb-check">
                <input
                  type="checkbox"
                  checked={blueprintOnly}
                  onChange={(event) => {
                    setBlueprintOnly(event.target.checked);
                    resetVisible();
                  }}
                />
                <span>Has blueprint reward</span>
              </label>
            </>
          ) : (
            <label className="field">
              <span>Output type</span>
              <select
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value);
                  resetVisible();
                }}
              >
                <option value="">All types</option>
                {blueprintTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field field-span scmdb-check">
            <input
              type="checkbox"
              checked={linkedOnly}
              onChange={(event) => {
                setLinkedOnly(event.target.checked);
                resetVisible();
              }}
            />
            <span>
              {tab === "missions"
                ? "Only missions linked to catalog blueprints"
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
              <MissionCard
                key={mission.id}
                mission={mission}
                active={selectedMissionId === mission.id}
                onSelect={() => selectMission(mission.id)}
              />
            ))
          ) : (
            (visibleItems as ScmdbBlueprint[]).map((bp) => (
              <BlueprintCard
                key={bp.id}
                blueprint={bp}
                active={selectedBlueprintId === bp.id}
                onSelect={() => selectBlueprint(bp.id)}
              />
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

      <p className="scmdb-attribution">{catalog.attribution}</p>
    </div>
  );
}

function MissionCard({
  mission,
  active,
  onSelect,
}: {
  mission: ScmdbMission;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={active ? "scmdb-card active" : "scmdb-card"}
      onClick={onSelect}
    >
      <div className="scmdb-card-top">
        <span className="scmdb-card-title">
          {mission.displayTitle || mission.title}
          {mission.mergeCount > 1 ? (
            <span className="scmdb-alt-count">
              +{mission.mergeCount - 1} merged
            </span>
          ) : null}
        </span>
        <span className="scmdb-card-giver">
          {mission.missionGiver ?? mission.factionName ?? "Unknown"}
        </span>
      </div>
      <div className="scmdb-card-meta">
        <span className="scmdb-chip scmdb-chip-system">
          {systemsLabel(mission.systems)}
        </span>
        <span className="scmdb-chip scmdb-chip-type">{mission.kind}</span>
        {mission.tags.map((tag) => (
          <span key={tag} className={`scmdb-chip ${tagClass(tag)}`}>
            {tag}
          </span>
        ))}
        {mission.hasBlueprints ? (
          <span className="scmdb-chip scmdb-chip-blueprint">Blueprint</span>
        ) : null}
        {mission.partyMax != null && mission.partyMax > 1 ? (
          <span className="scmdb-chip scmdb-chip-party">
            Party ≤{mission.partyMax}
          </span>
        ) : null}
        {mission.cargoHint ? (
          <span className="scmdb-chip scmdb-chip-cargo">{mission.cargoHint}</span>
        ) : null}
      </div>
      <div className="scmdb-card-rewards">
        <span>
          Reward <strong>{formatAuec(mission.rewardAuec)}</strong>
        </span>
        <span>
          Base XP <strong>{formatXp(mission.baseXp)}</strong>
        </span>
        {mission.minStandingName || mission.minRep != null ? (
          <span>
            Rep{" "}
            <strong>
              {mission.repRequirementUnknown
                ? "unknown"
                : mission.minStandingName ??
                  (mission.minRep != null
                    ? Math.round(mission.minRep)
                    : "—")}
            </strong>
          </span>
        ) : null}
      </div>
    </button>
  );
}

function BlueprintCard({
  blueprint,
  active,
  onSelect,
}: {
  blueprint: ScmdbBlueprint;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={active ? "scmdb-card active" : "scmdb-card"}
      onClick={onSelect}
    >
      <div className="scmdb-card-top">
        <span className="scmdb-card-title">{blueprint.name}</span>
        <span className="scmdb-card-giver">
          {blueprint.typeLabel ?? blueprint.kind}
        </span>
      </div>
      <div className="scmdb-card-meta">
        {blueprint.availableByDefault ? (
          <span className="scmdb-chip scmdb-chip-unique">Default unlock</span>
        ) : null}
        {blueprint.unlockingMissionsCount > 0 ? (
          <span className="scmdb-chip scmdb-chip-type">
            {blueprint.unlockingMissionsCount} unlock mission
            {blueprint.unlockingMissionsCount === 1 ? "" : "s"}
          </span>
        ) : null}
        <span className="scmdb-chip scmdb-chip-cargo">
          {blueprint.materials.length} materials
        </span>
        {blueprint.relatedMissions.length ? (
          <span className="scmdb-chip scmdb-chip-blueprint">
            {blueprint.relatedMissions.length} linked mission
            {blueprint.relatedMissions.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      <div className="scmdb-card-rewards">
        <span>
          Craft time <strong>{blueprint.craftTimeLabel ?? "—"}</strong>
        </span>
        <span>
          Ingredients{" "}
          <strong>
            {blueprint.materials
              .slice(0, 2)
              .map((mat) => mat.materialName)
              .join(", ")}
            {blueprint.materials.length > 2 ? "…" : ""}
          </strong>
        </span>
      </div>
    </button>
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
      <h3>{mission.displayTitle || mission.title}</h3>
      <p className="scmdb-detail-lead">
        {systemsLabel(mission.systems)} · {mission.kind}
        {mission.missionGiver ? ` · ${mission.missionGiver}` : ""}
        {mission.factionName && mission.factionName !== mission.missionGiver
          ? ` · ${mission.factionName}`
          : ""}
      </p>

      <div className="scmdb-card-meta scmdb-detail-tags">
        {mission.tags.map((tag) => (
          <span key={tag} className={`scmdb-chip ${tagClass(tag)}`}>
            {tag}
          </span>
        ))}
        {mission.hasBlueprints ? (
          <span className="scmdb-chip scmdb-chip-blueprint">Blueprint</span>
        ) : null}
        {mission.mergeCount > 1 ? (
          <span className="scmdb-chip scmdb-chip-type">
            {mission.mergeCount} similar merged
          </span>
        ) : null}
        {mission.instanceCount > 1 ? (
          <span className="scmdb-chip scmdb-chip-system">
            {mission.instanceCount} instances
          </span>
        ) : null}
      </div>

      <dl className="scmdb-facts scmdb-facts-grid">
        <div>
          <dt>Reward</dt>
          <dd>{formatAuec(mission.rewardAuec)}</dd>
        </div>
        <div>
          <dt>Base XP</dt>
          <dd>{formatXp(mission.baseXp)}</dd>
        </div>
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
          <dt>Party / cargo</dt>
          <dd>
            {mission.partyMax != null ? `≤${mission.partyMax}` : "—"}
            {mission.cargoHint ? ` · ${mission.cargoHint}` : ""}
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
              mission.hasChain ? "Chain" : null,
              mission.onceOnly ? "Once only" : null,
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

      <div className="scmdb-card-meta scmdb-detail-tags">
        <span className="scmdb-chip scmdb-chip-cargo">
          {blueprint.materials.length} materials
        </span>
        {blueprint.availableByDefault ? (
          <span className="scmdb-chip scmdb-chip-unique">Default unlock</span>
        ) : (
          <span className="scmdb-chip scmdb-chip-type">
            {blueprint.unlockingMissionsCount} unlock mission
            {blueprint.unlockingMissionsCount === 1 ? "" : "s"}
          </span>
        )}
        {orgCanCraft ? (
          <span className="scmdb-chip scmdb-chip-blueprint">Org can craft</span>
        ) : (
          <span className="scmdb-chip scmdb-chip-illegal">Stock short</span>
        )}
      </div>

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

      <h4>Crew who can craft / unlock</h4>
      {unlockInfo?.mode === "default" ? (
        <p className="empty-state compact">
          Marked available by default — no unlock mission gate in Wiki data.
          Anyone can craft once materials are in org inventory.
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
