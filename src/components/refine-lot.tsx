"use client";

import "./mining-runs.css";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  refineLotsAction,
  setBaseLocationAction,
  undoRefineAction,
} from "@/app/actions";
import { BandBadge } from "@/components/quality-band";
import { baseMaterialName } from "@/lib/material-form";
import type { MinablesPayload } from "@/lib/minable-types";
import { canRefine } from "@/lib/mining-run";
import type { MiningEntry, RefineItem, RefineUndo } from "@/lib/mining-types";
import {
  defaultMethod,
  defaultRefinery,
  defaultRefineryNote,
  estimateRefine,
  findMethod,
  findRefinery,
  formatAuec,
  formatMinutes,
  formatPercent,
  REFINE_METHODS,
  REFINERIES,
} from "@/lib/refinery";
import { SNAPSHOT_BONUSES, type RefineryBonuses } from "@/lib/refinery-bonuses";
import { REFINERY_DATA } from "@/lib/refinery-data";
import { useRouter } from "@/lib/use-router";

type RefineSettings = {
  /** Org base location (default refinery); null when none is set. */
  baseLocation: string | null;
  /** Refined sell prices in aUEC per SCU, by lowercase material name. */
  prices: Map<string, number>;
  /** UEX station yield bonuses. */
  bonuses: RefineryBonuses;
};

const RefineSettingsContext = createContext<RefineSettings>({
  baseLocation: null,
  prices: new Map(),
  bonuses: SNAPSHOT_BONUSES,
});

/** Gives the refine dialogs the org base location and refined sell prices. */
export function RefineSettingsProvider({
  baseLocation,
  minables,
  children,
}: {
  baseLocation: string | null;
  minables: MinablesPayload;
  children: ReactNode;
}) {
  const value = useMemo<RefineSettings>(() => {
    const prices = new Map<string, number>();
    for (const material of minables.materials) {
      if (material.form === "refined" && material.priceSell && material.priceSell > 0) {
        prices.set(material.name.toLowerCase(), material.priceSell);
      }
    }
    return { baseLocation, prices, bonuses: minables.refineryBonuses ?? SNAPSHOT_BONUSES };
  }, [baseLocation, minables]);
  return (
    <RefineSettingsContext.Provider value={value}>{children}</RefineSettingsContext.Provider>
  );
}

export type RefineNotice = {
  kind: "success" | "error";
  message: string;
  /** Present while the refine can still be put back. */
  undo?: RefineUndo[];
};

type RefineRequest = { lots: MiningEntry[]; partial: boolean };

function formatQty(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

/** Refine and undo calls, the open dialog, and the feedback line they leave behind. */
export function useRefine() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<RefineNotice | null>(null);
  const [request, setRequest] = useState<RefineRequest | null>(null);

  async function refine(items: RefineItem[]) {
    setBusy(true);
    setNotice(null);
    setRequest(null);
    try {
      const result = await refineLotsAction(items);
      if (result.ok) {
        setNotice({ kind: "success", message: result.message, undo: result.undo });
      } else {
        setNotice({ kind: "error", message: result.error, undo: result.undo });
      }
      if (result.ok || result.undo) router.refresh();
    } catch {
      setNotice({ kind: "error", message: "Could not refine. Try again." });
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    const steps = notice?.undo;
    if (!steps) return;
    setBusy(true);
    try {
      const result = await undoRefineAction(steps);
      setNotice(
        result.ok
          ? { kind: "success", message: "Undid the refine." }
          : { kind: "error", message: result.error },
      );
      router.refresh();
    } catch {
      setNotice({ kind: "error", message: "Could not undo. Try again." });
    } finally {
      setBusy(false);
    }
  }

  return {
    busy,
    notice,
    request,
    open: (lots: MiningEntry[], options?: { partial?: boolean }) =>
      setRequest({ lots, partial: Boolean(options?.partial) }),
    close: () => setRequest(null),
    refine,
    undo,
    dismiss: () => setNotice(null),
  };
}

export type RefineController = ReturnType<typeof useRefine>;

/** Outcome of the last refine with an Undo button. */
export function RefineNoticeBar({
  notice,
  busy,
  onUndo,
  onDismiss,
}: {
  notice: RefineNotice | null;
  busy: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  return (
    <div
      className={`refine-notice refine-notice-${notice.kind}`}
      role={notice.kind === "error" ? "alert" : "status"}
      data-testid="refine-notice"
    >
      <span>{notice.message}</span>
      {notice.undo ? (
        <button
          type="button"
          className="btn-secondary"
          data-testid="refine-undo"
          disabled={busy}
          onClick={onUndo}
        >
          Undo
        </button>
      ) : null}
      <button
        type="button"
        className="btn-ghost"
        aria-label="Dismiss"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
}

/** Where and how a refined lot was refined, for lots made by the Refine action. */
export function RefineMeta({ lot }: { lot: MiningEntry }) {
  if (!lot.refinery_location || !lot.refine_method) return null;
  const yieldText = lot.refine_yield != null ? `, ${formatPercent(lot.refine_yield)} yield` : "";
  const from =
    lot.refined_input_quantity != null
      ? ` from ${formatQty(lot.refined_input_quantity)} SCU`
      : "";
  return (
    <span
      className="refine-meta"
      data-testid="refine-meta"
      title={`Refined at ${lot.refinery_location} with ${lot.refine_method}${yieldText}${from}`}
    >
      {lot.refinery_location} · {lot.refine_method}
      {yieldText}
    </span>
  );
}

const METHOD_KEY = "sc-org-refine-method";

function storedMethodId(): string {
  try {
    const stored = window.localStorage.getItem(METHOD_KEY);
    if (stored && findMethod(stored)) return stored;
  } catch {
    // Storage blocked: fall back to the default method.
  }
  return defaultMethod().id;
}

function rememberMethod(id: string) {
  try {
    window.localStorage.setItem(METHOD_KEY, id);
  } catch {
    // Not remembering the choice is harmless.
  }
}

function RefineDialogBody({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: RefineRequest;
  busy: boolean;
  onClose: () => void;
  onConfirm: (items: RefineItem[]) => void;
}) {
  const router = useRouter();
  const { baseLocation, prices, bonuses } = useContext(RefineSettingsContext);
  const { lots, partial } = request;
  const single = lots.length === 1 ? lots[0] : null;
  const [amount, setAmount] = useState(
    single && !partial ? String(Math.round(single.quantity * 1e6) / 1e6) : "",
  );
  const [refineryName, setRefineryName] = useState("");
  const [methodId, setMethodId] = useState(storedMethodId);
  const [outputs, setOutputs] = useState<Record<string, string>>({});
  const [baseError, setBaseError] = useState<string | null>(null);
  const [savingBase, setSavingBase] = useState(false);
  const firstField = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  const method = findMethod(methodId) ?? defaultMethod();
  const chosenRefinery = refineryName ? findRefinery(refineryName) : null;

  const rows = lots.map((lot) => {
    const fallback = defaultRefinery(lot.location, baseLocation);
    const refinery = chosenRefinery ?? fallback.refinery;
    const parsed = single ? Number(amount) : lot.quantity;
    const valid =
      Number.isFinite(parsed) && parsed > 0 && parsed <= lot.quantity + 1e-9;
    const quantity = valid ? Math.min(parsed, lot.quantity) : 0;
    const price = prices.get(baseMaterialName(lot.material_name).toLowerCase()) ?? null;
    const estimate = estimateRefine({
      materialName: lot.material_name,
      quantity,
      method,
      refinery,
      price,
      bonuses,
    });
    const typed = outputs[lot.id];
    const override = typed !== undefined && typed.trim() !== "" ? Number(typed) : null;
    const outputValid =
      override == null || (Number.isFinite(override) && override > 0 && override <= quantity + 1e-9);
    const adjusted = override != null && outputValid && valid;
    const output = adjusted ? Math.round(override * 100) / 100 : estimate.output;
    return {
      lot,
      refinery,
      reason: chosenRefinery ? null : fallback.reason,
      valid,
      quantity,
      estimate,
      typed,
      outputValid,
      adjusted,
      output,
      fraction: quantity > 0 ? output / quantity : estimate.fraction,
      value: price != null && price > 0 ? Math.round(output * price) : null,
    };
  });

  const allValid = rows.every((row) => row.valid && row.outputValid && row.output > 0);
  const totals = rows.reduce(
    (sum, row) => ({
      input: sum.input + row.quantity,
      output: sum.output + row.output,
      fee: sum.fee + row.estimate.fee,
      minutes: Math.max(sum.minutes, row.estimate.minutes),
      value: row.value == null ? sum.value : (sum.value ?? 0) + row.value,
      priced: sum.priced + (row.value == null ? 0 : 1),
    }),
    { input: 0, output: 0, fee: 0, minutes: 0, value: null as number | null, priced: 0 },
  );

  const shownRefinery = single ? rows[0].refinery : chosenRefinery;
  const baseRefinery = findRefinery(baseLocation);
  const canSetBase =
    shownRefinery != null && baseRefinery?.name !== shownRefinery.name;

  async function saveBase(location: string | null) {
    setSavingBase(true);
    setBaseError(null);
    try {
      const result = await setBaseLocationAction(location);
      if (result.ok) router.refresh();
      else setBaseError(result.error);
    } catch {
      setBaseError("Could not save the base location.");
    } finally {
      setSavingBase(false);
    }
  }

  function submit() {
    if (!allValid) return;
    rememberMethod(method.id);
    onConfirm(
      rows.map((row) => ({
        id: row.lot.id,
        quantity:
          row.quantity >= row.lot.quantity - 1e-9 ? null : row.quantity,
        refineryLocation: row.refinery.name,
        method: method.name,
        output: row.adjusted ? row.output : null,
      })),
    );
  }

  const defaultText = single
    ? `Default: ${rows[0].refinery.name} (${defaultRefineryNote(rows[0].reason ?? "fallback")})`
    : "Default for each lot (its location, else org base, else Levski)";
  const title = single
    ? `Refine ${baseMaterialName(single.material_name)}`
    : `Refine ${lots.length} lots`;

  return (
    <div
      className="refine-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="refine-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="refine-dialog"
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="refine-dialog-head">
          <h3>{title}</h3>
          <button type="button" className="btn-ghost" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {single ? (
          <div className="refine-field">
            <label htmlFor="refine-amount">Unrefined to refine (SCU)</label>
            <div className="refine-amount-row">
              <input
                id="refine-amount"
                ref={(node) => {
                  if (partial) firstField.current = node;
                }}
                type="number"
                step="any"
                min="0.001"
                max={single.quantity}
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setOutputs({});
                }}
                placeholder={`of ${formatQty(single.quantity)}`}
                aria-label={`SCU of ${single.material_name} to refine, up to ${formatQty(single.quantity)}`}
                data-testid="refine-amount"
              />
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setAmount(String(Math.round(single.quantity * 1e6) / 1e6));
                  setOutputs({});
                }}
              >
                All {formatQty(single.quantity)}
              </button>
              {single.ore_quality != null ? <BandBadge quality={single.ore_quality} /> : null}
            </div>
          </div>
        ) : (
          <ul className="refine-lot-list" data-testid="refine-lot-list">
            {rows.map((row) => (
              <li key={row.lot.id}>
                <span className="refine-lot-name">
                  {baseMaterialName(row.lot.material_name)}
                  {row.lot.ore_quality != null ? (
                    <BandBadge quality={row.lot.ore_quality} />
                  ) : null}
                </span>
                <span className="refine-lot-qty">
                  {formatQty(row.lot.quantity)} SCU →{" "}
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    className={row.outputValid ? "refine-lot-output" : "refine-lot-output invalid"}
                    value={row.typed ?? formatQty(row.estimate.output)}
                    onChange={(event) =>
                      setOutputs((prev) => ({ ...prev, [row.lot.id]: event.target.value }))
                    }
                    aria-label={`Refined SCU of ${baseMaterialName(row.lot.material_name)} ${row.lot.ore_quality ?? ""}`}
                    data-testid="refine-lot-output"
                  />{" "}
                  SCU
                </span>
                <span className="refine-lot-where">
                  {row.refinery.name} · {formatPercent(row.fraction)}
                  {row.adjusted ? " (adjusted)" : ""}
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="refine-field">
          <label htmlFor="refine-refinery">Refinery</label>
          <div className="refine-amount-row">
            <select
              id="refine-refinery"
              ref={(node) => {
                if (!partial) firstField.current = node;
              }}
              value={refineryName}
              onChange={(event) => {
                setRefineryName(event.target.value);
                setOutputs({});
              }}
              data-testid="refine-refinery"
            >
              <option value="">{defaultText}</option>
              {(["Stanton", "Pyro", "Nyx"] as const).map((system) => (
                <optgroup key={system} label={system}>
                  {REFINERIES.filter((refinery) => refinery.system === system).map(
                    (refinery) => (
                      <option key={refinery.name} value={refinery.name}>
                        {refinery.name}
                      </option>
                    ),
                  )}
                </optgroup>
              ))}
            </select>
            {canSetBase ? (
              <button
                type="button"
                className="btn-ghost"
                disabled={savingBase}
                onClick={() => saveBase(shownRefinery.name)}
                data-testid="refine-set-base"
                title="Use this refinery as the default for every refine"
              >
                Make org base
              </button>
            ) : null}
          </div>
          <p className="refine-hint" data-testid="refine-base-hint">
            Org base location: {baseRefinery ? baseRefinery.name : "not set (Levski is used)"}.
            {baseRefinery ? (
              <>
                {" "}
                <button
                  type="button"
                  className="btn-ghost refine-inline-btn"
                  disabled={savingBase}
                  onClick={() => saveBase(null)}
                  data-testid="refine-clear-base"
                >
                  Clear
                </button>
              </>
            ) : null}
          </p>
          {baseError ? (
            <p className="form-error" role="alert">
              {baseError}
            </p>
          ) : null}
        </div>

        <div className="refine-field">
          <label htmlFor="refine-method">Method</label>
          <select
            id="refine-method"
            value={method.id}
            onChange={(event) => {
              setMethodId(event.target.value);
              setOutputs({});
            }}
            data-testid="refine-method"
          >
            {REFINE_METHODS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}: yield {option.yieldRating}, cost {option.costRating}, speed{" "}
                {option.speedRating}
              </option>
            ))}
          </select>
        </div>

        <div className="refine-preview" data-testid="refine-preview" aria-live="polite">
          {single ? (
            <>
              <div className="refine-output-row">
                <label htmlFor="refine-output-input">Refined result (SCU)</label>
                <input
                  id="refine-output-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className={rows[0].outputValid ? undefined : "invalid"}
                  value={rows[0].typed ?? (allValid ? formatQty(rows[0].estimate.output) : "")}
                  onChange={(event) =>
                    setOutputs({ [rows[0].lot.id]: event.target.value })
                  }
                  disabled={!rows[0].valid}
                  data-testid="refine-output-input"
                />
                {rows[0].adjusted ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setOutputs({})}
                    data-testid="refine-output-reset"
                  >
                    Use suggested {formatQty(rows[0].estimate.output)}
                  </button>
                ) : null}
              </div>
              {!rows[0].outputValid ? (
                <p className="form-error" role="alert">
                  The refined result must be above 0 and no more than the SCU put in.
                </p>
              ) : null}
              <p className="refine-preview-main">
                <strong data-testid="refine-output">
                  {allValid ? formatQty(rows[0].output) : "–"} SCU refined
                </strong>{" "}
                from {allValid ? formatQty(rows[0].quantity) : "–"} SCU unrefined
                <span className="refine-yield">
                  {" "}
                  · yield {allValid ? formatPercent(rows[0].fraction) : "–"}
                  {rows[0].adjusted
                    ? ` (adjusted; suggested ${formatPercent(rows[0].estimate.fraction)})`
                    : rows[0].estimate.bonusPercent !== 0
                      ? ` (${formatPercent(rows[0].estimate.base)} ${rows[0].estimate.bonusPercent > 0 ? "+" : "−"} ${Math.abs(rows[0].estimate.bonusPercent)}% station bonus)`
                      : ` (${rows[0].refinery.name} has no UEX bonus for this ore)`}
                </span>
              </p>
            </>
          ) : (
            <p className="refine-preview-main">
              <strong data-testid="refine-output">
                {allValid ? formatQty(totals.output) : "–"} SCU refined
              </strong>{" "}
              from {formatQty(totals.input)} SCU unrefined across {lots.length} lots
            </p>
          )}
          <p className="refine-preview-extra">
            Fee ≈ {formatAuec(totals.fee)}
            {" · "}
            {totals.value != null
              ? `value ≈ ${formatAuec(totals.value)}${totals.priced < rows.length ? " (partial: some materials have no price)" : ""}`
              : "value unknown (no price data)"}
            {" · "}≈ {formatMinutes(totals.minutes)}
          </p>
          <p className="refine-hint">
            Station bonuses are from UEX (unlisted ones count as 0%). Method yield, fee and time
            are community estimates for game {REFINERY_DATA.gameVersion}, not verified against the
            game. Fees are shown for information only. You can type a different refined result.
          </p>
        </div>

        <div className="refine-dialog-actions">
          <button type="button" className="btn-ghost" onClick={onClose} data-testid="refine-cancel">
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={busy || !allValid}
            data-testid="refine-confirm"
          >
            {single ? "Refine" : `Refine ${lots.length} lots`}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Dialog for the refine request, if any: refinery, method, quantity and a live yield preview. */
export function RefineDialog({ refining }: { refining: RefineController }) {
  if (!refining.request) return null;
  const key = refining.request.lots.map((lot) => lot.id).join(",") + refining.request.partial;
  return (
    <RefineDialogBody
      key={key}
      request={refining.request}
      busy={refining.busy}
      onClose={refining.close}
      onConfirm={refining.refine}
    />
  );
}

/** Opens the refine dialog for an unrefined lot: all of it, or part of it. */
export function RefineLotButton({
  lot,
  busy,
  onOpen,
  partOnly = false,
}: {
  lot: MiningEntry;
  busy: boolean;
  onOpen: (lots: MiningEntry[], options?: { partial?: boolean }) => void;
  /** Entry list keeps only Part… here; Refine lives with Edit and Delete. */
  partOnly?: boolean;
}) {
  if (!canRefine(lot)) return null;
  return (
    <span className="refine-actions">
      {partOnly ? null : (
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          data-testid="refine-lot"
          title={`Refine ${formatQty(lot.quantity)} SCU of ${lot.material_name}: choose refinery and method`}
          onClick={() => onOpen([lot])}
        >
          Refine
        </button>
      )}
      {lot.quantity > 0.001 ? (
        <button
          type="button"
          className="btn-ghost"
          disabled={busy}
          data-testid="refine-part"
          title="Refine only part of this lot"
          onClick={() => onOpen([lot], { partial: true })}
        >
          Part…
        </button>
      ) : null}
    </span>
  );
}
