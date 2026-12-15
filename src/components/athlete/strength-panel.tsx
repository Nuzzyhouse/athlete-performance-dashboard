import { formatDateMDY } from "@/lib/dates";
import { Sparkline } from "@/components/sparkline";
import { asymmetryPct, strengthLabel } from "@/lib/vald/strength-mapping";

/** Left/right differences above this are flagged, the usual cut-off for NordBord/ForceFrame screening. */
const ASYMMETRY_FLAG_PCT = 15;

interface StrengthTestLike {
  id: string;
  date: Date;
  device: string;
  test: string;
  position: string | null;
  direction: string;
  leftMax: number;
  rightMax: number;
}

interface Group {
  label: string;
  tests: StrengthTestLike[]; // oldest first
}

const DEVICES: { key: string; title: string }[] = [
  { key: "nordbord", title: "NordBord" },
  { key: "forceframe", title: "ForceFrame" },
];

function groupTests(tests: StrengthTestLike[], device: string): Group[] {
  const groups = new Map<string, Group>();
  for (const t of tests) {
    if (t.device !== device) continue;
    const key = `${t.position ?? t.test}|${t.direction}`;
    const g = groups.get(key) ?? { label: strengthLabel(t), tests: [] };
    g.tests.push(t);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

function fmtChange(latest: number, previous: number | undefined) {
  if (previous === undefined || previous <= 0) return null;
  const pct = ((latest - previous) / previous) * 100;
  return (
    <span style={{ color: pct < 0 ? "var(--red)" : "var(--text-mute)", fontSize: "0.72rem" }}>
      {pct >= 0 ? "+" : ""}
      {pct.toFixed(0)}%
    </span>
  );
}

export function StrengthPanel({ tests }: { tests: StrengthTestLike[] }) {
  const ascending = [...tests].sort((a, b) => a.date.getTime() - b.date.getTime());

  return (
    <div>
      <h2 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.75rem" }}>
        Strength — NordBord &amp; ForceFrame
      </h2>

      {tests.length === 0 ? (
        <p style={{ fontSize: "0.85rem", color: "var(--text-mute)" }}>
          No NordBord or ForceFrame tests imported yet. Pull them in from the Sync page.
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {DEVICES.map(({ key, title }) => {
            const groups = groupTests(ascending, key);
            if (groups.length === 0) return null;
            return (
              <div key={key} className="card" style={{ padding: "0.9rem 1.1rem", overflowX: "auto" }}>
                <h3 style={{ fontSize: "0.85rem", fontWeight: 700, marginBottom: "0.5rem" }}>{title}</h3>
                <table className="data-table" style={{ fontSize: "0.8rem" }}>
                  <thead>
                    <tr>
                      <th>Test</th>
                      <th>Last tested</th>
                      <th>Left (N)</th>
                      <th>Right (N)</th>
                      <th>Asymmetry</th>
                      <th>Best (N)</th>
                      <th>Trend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => {
                      const latest = g.tests[g.tests.length - 1];
                      const prev = g.tests[g.tests.length - 2];
                      const asym = asymmetryPct(latest.leftMax, latest.rightMax);
                      const weaker = latest.leftMax < latest.rightMax ? "L" : "R";
                      const best = Math.max(...g.tests.map((t) => Math.max(t.leftMax, t.rightMax)));
                      const trend = g.tests.map((t) => (t.leftMax + t.rightMax) / 2);
                      return (
                        <tr key={g.label}>
                          <td style={{ fontWeight: 600 }}>{g.label}</td>
                          <td>
                            {formatDateMDY(latest.date)}
                            <span style={{ color: "var(--text-mute)", fontSize: "0.72rem" }}>
                              {" "}
                              · {g.tests.length} test{g.tests.length === 1 ? "" : "s"}
                            </span>
                          </td>
                          <td>
                            {Math.round(latest.leftMax)} {fmtChange(latest.leftMax, prev?.leftMax)}
                          </td>
                          <td>
                            {Math.round(latest.rightMax)} {fmtChange(latest.rightMax, prev?.rightMax)}
                          </td>
                          <td>
                            {asym > ASYMMETRY_FLAG_PCT ? (
                              <span className="tag tag-red">
                                {asym.toFixed(0)}% {weaker} weaker
                              </span>
                            ) : (
                              `${asym.toFixed(0)}%`
                            )}
                          </td>
                          <td>{Math.round(best)}</td>
                          <td>
                            <Sparkline values={trend} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
