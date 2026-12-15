const fs = require("fs");
const path = "src/components/mining-entry-list.tsx";
let c = fs.readFileSync(path, "utf8");
const nl = c.includes("\r\n") ? "\r\n" : "\n";
c = c.replace(/\r\n/g, "\n");

c = c.replace(
  'type EntryGroupBy = "none" | "day" | "week" | "month" | "band";',
  'type EntryGroupBy = "day" | "week" | "month";',
);
c = c.replace(
  `const GROUP_OPTIONS: { key: EntryGroupBy; label: string }[] = [
  { key: "none", label: "None" },
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "band", label: "Band" },
];`,
  `const GROUP_OPTIONS: { key: EntryGroupBy; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];`,
);
c = c.replace(
  'const [groupBy, setGroupBy] = useState<EntryGroupBy>("none");',
  'const [groupBy, setGroupBy] = useState<EntryGroupBy>("day");',
);

const bandBlock = `  const bandGroups = useMemo(() => {
    if (groupBy !== "band") return null;
    const order = [...QUALITY_BANDS.map((b) => b.band).reverse(), LEGACY_BAND];
    return order
      .map((band) => ({
        band,
        rows: visible
          .map(({ run, lots }) => ({
            run,
            lots: lots.filter((lot) => entryBand(lot) === band),
          }))
          .filter((item) => item.lots.length > 0),
      }))
      .filter((group) => group.rows.length > 0);
  }, [groupBy, visible]);

  const dateGroups = useMemo(() => {
    if (groupBy !== "day" && groupBy !== "week" && groupBy !== "month") return null;
    const buckets = new Map();`;

const dateOnly = `  const dateGroups = useMemo(() => {
    const buckets = new Map();`;

if (!c.includes(bandBlock)) throw new Error("band block missing");
c = c.replace(bandBlock, dateOnly);

const oldRender = `      ) : bandGroups ? (
        bandGroups.map((group) => (
          <section
            key={group.band}
            className={\`band-group \${bandTone(group.band)}\`}
          >
            <h3 className="band-group-title">
              <BandChip band={group.band} />
              <span className="band-group-range">
                {group.band === LEGACY_BAND
                  ? "older entries logged as purity %"
                  : \`quality \${formatBandRange(QUALITY_BANDS[group.band - 1])}\`}
              </span>
              <span className="form-section-count">
                {group.rows.reduce((sum, row) => sum + row.lots.length, 0)}
              </span>
            </h3>
            {group.rows.map(renderRun)}
          </section>
        ))
      ) : dateGroups ? (
        dateGroups.map((group) => (`;

const newRender = `      ) : (
        dateGroups.map((group) => (`;

if (!c.includes(oldRender)) {
  // try with actual backticks in file
  const idx = c.indexOf(") : bandGroups ? (");
  console.log("idx", idx, c.slice(idx, idx+80));
  throw new Error("render missing");
}
c = c.replace(oldRender, newRender);

// Fix trailing ternary - was dateGroups ? (...) : visible.map
// After change should just be dateGroups.map without else visible
const trail = `        ))
      ) : (
        visible.map(renderRun)
      )}`;
const trailNew = `        ))
      )}`;
if (!c.includes(trail)) throw new Error("trail missing");
c = c.replace(trail, trailNew);

if (c.includes("bandGroups") || c.includes('"none"') || c.includes('"band"')) {
  // check remaining
  const left = [...c.matchAll(/bandGroups|"none"|"band"/g)].map(m => m[0] + "@" + m.index);
  console.log("left", left);
}

if (nl === "\r\n") c = c.replace(/\n/g, "\r\n");
fs.writeFileSync(path, c);
console.log("ok");
