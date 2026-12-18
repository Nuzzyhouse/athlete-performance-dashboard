import Link from "next/link";
import { getForceBalanceData, type ForceBalanceRow } from "@/lib/data/force-balance";
import { FORCE_HIGH_MIN, FORCE_LOW_MAX, type ForceStatus } from "@/lib/force-balance";
import { toClubISODate } from "@/lib/dates";

const LOW_LABEL = `Both ${FORCE_LOW_MAX.toFixed(1)} or lower`;
const HIGH_LABEL = `Both above ${FORCE_HIGH_MIN.toFixed(1)}`;

const STATUS_STYLE: Record<ForceStatus, { dot: string; rowBg?: string; tagClass?: string; label?: string }> = {
  low: { dot: "var(--red)", rowBg: "var(--red-bg)", tagClass: "tag-red", label: LOW_LABEL },
  high: { dot: "var(--green)", rowBg: "var(--green-bg)", tagClass: "tag-green", label: HIGH_LABEL },
  middle: { dot: "var(--text-mute)" },
};

const signedPct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;

const WIDTH = 720;
const HEIGHT = 480;
const PAD = 56;

function ForceChart({ rows }: { rows: ForceBalanceRow[] }) {
  // Both axes share one range so the dashed "equal" line is a true diagonal.
  const values = rows.flatMap((r) => [r.concentric, r.eccentric]);
  const min = Math.floor(Math.min(...values, FORCE_LOW_MAX) - 1);
  const max = Math.ceil(Math.max(...values, FORCE_HIGH_MIN) + 1);
  const x = (v: number) => PAD + ((v - min) / (max - min)) * (WIDTH - PAD * 2);
  const y = (v: number) => HEIGHT - PAD - ((v - min) / (max - min)) * (HEIGHT - PAD * 2);
  const ticks: number[] = [];
  for (let t = Math.ceil(min / 2) * 2; t <= max; t += 2) ticks.push(t);

  return (
    <div style={{ overflowX: "auto" }}>
      <svg
        width="100%"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        style={{ minWidth: 560 }}
        role="group"
        aria-label="Concentric vs. eccentric peak force per body mass, one dot per athlete"
      >
        <rect
          x={x(min)}
          y={y(FORCE_LOW_MAX)}
          width={x(FORCE_LOW_MAX) - x(min)}
          height={y(min) - y(FORCE_LOW_MAX)}
          fill="var(--red-bg)"
        />
        <rect
          x={x(FORCE_HIGH_MIN)}
          y={y(max)}
          width={x(max) - x(FORCE_HIGH_MIN)}
          height={y(FORCE_HIGH_MIN) - y(max)}
          fill="var(--green-bg)"
        />
        <text x={x(min) + 8} y={y(FORCE_LOW_MAX) - 6} fontSize="11" fill="var(--text-sec)">
          {LOW_LABEL}
        </text>
        <text x={x(max)} y={y(max) - 8} fontSize="11" fill="var(--text-sec)" textAnchor="end">
          {HIGH_LABEL}
        </text>

        <line x1={x(min)} y1={y(min)} x2={x(max)} y2={y(max)} stroke="var(--text-mute)" strokeDasharray="4 4" opacity={0.6} />

        <line x1={PAD} y1={HEIGHT - PAD} x2={WIDTH - PAD} y2={HEIGHT - PAD} stroke="var(--text-mute)" />
        <line x1={PAD} y1={PAD} x2={PAD} y2={HEIGHT - PAD} stroke="var(--text-mute)" />
        {ticks.map((t) => (
          <g key={t} fontSize="11" fill="var(--text-mute)">
            <text x={x(t)} y={HEIGHT - PAD + 16} textAnchor="middle">
              {t}
            </text>
            <text x={PAD - 8} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        <text x={WIDTH / 2} y={HEIGHT - 14} fontSize="12" fill="var(--text-sec)" textAnchor="middle">
          Eccentric Peak Force / BM (N/kg) →
        </text>
        <text
          x={16}
          y={HEIGHT / 2}
          fontSize="12"
          fill="var(--text-sec)"
          textAnchor="middle"
          transform={`rotate(-90, 16, ${HEIGHT / 2})`}
        >
          Concentric Peak Force / BM (N/kg) →
        </text>

        {rows.map((r) => {
          const summary = `${r.athleteName} (${r.level}) — concentric ${r.concentric.toFixed(1)}, eccentric ${r.eccentric.toFixed(1)} N/kg, ${signedPct(r.diffPct)}`;
          return (
            <Link key={r.athleteId} href={`/athletes/${r.athleteId}`} aria-label={summary} prefetch={false}>
              <circle
                cx={x(r.eccentric)}
                cy={y(r.concentric)}
                r={6}
                fill={STATUS_STYLE[r.status].dot}
                stroke="var(--card)"
                strokeWidth={2}
              >
                <title>{summary}</title>
              </circle>
            </Link>
          );
        })}
      </svg>
    </div>
  );
}

export async function ForceBalance() {
  const { rows, missing, error } = await getForceBalanceData();

  if (error || rows.length === 0) {
    return (
      <p style={{ fontSize: "0.85rem", color: "var(--text-mute)" }}>
        {error ??
          (missing.length > 0
            ? "The latest CMJ tests couldn't be read from VALD. Reload the page to try again."
            : "No synced CMJ tests yet.")}
      </p>
    );
  }

  const count = (s: ForceStatus) => rows.filter((r) => r.status === s).length;

  return (
    <div>
      <p style={{ fontSize: "0.82rem", color: "var(--text-mute)", marginBottom: "0.75rem" }}>
        Each athlete&apos;s latest synced CMJ, averaged across trials. Peak forces are in N/kg. % difference = (concentric − eccentric) ÷
        eccentric, so a positive number means concentric is higher. On the dashed line the two are equal.
      </p>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <span className="tag tag-red">
          {LOW_LABEL}: {count("low")}
        </span>
        <span className="tag tag-green">
          {HIGH_LABEL}: {count("high")}
        </span>
        <span className="tag tag-mute">Everyone else: {count("middle")}</span>
      </div>

      <ForceChart rows={rows} />

      <div style={{ maxHeight: 480, overflowY: "auto", marginTop: "1rem" }}>
        <table className="data-table" style={{ fontSize: "0.82rem" }}>
          <thead>
            <tr>
              <th>Athlete</th>
              <th>Concentric</th>
              <th>Eccentric</th>
              <th>% Difference</th>
              <th>Con. Impulse (N·s)</th>
              <th>Ecc. Duration (ms)</th>
              <th>Flag</th>
              <th>Tested</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const style = STATUS_STYLE[r.status];
              return (
                <tr key={r.athleteId} style={{ background: style.rowBg }}>
                  <td>
                    <Link href={`/athletes/${r.athleteId}`} style={{ fontWeight: 600 }} prefetch={false}>
                      {r.athleteName}
                    </Link>
                  </td>
                  <td>{r.concentric.toFixed(1)}</td>
                  <td>{r.eccentric.toFixed(1)}</td>
                  <td style={{ fontWeight: 700 }}>{signedPct(r.diffPct)}</td>
                  <td>{r.concentricImpulse?.toFixed(1) ?? "—"}</td>
                  <td>{r.eccentricDurationMs?.toFixed(0) ?? "—"}</td>
                  <td>{style.label && <span className={`tag ${style.tagClass}`}>{style.label}</span>}</td>
                  <td style={{ color: "var(--text-mute)" }}>{toClubISODate(r.testDate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {missing.length > 0 && (
        <p style={{ fontSize: "0.78rem", color: "var(--text-mute)", marginTop: "0.75rem" }}>
          No force data could be read for: {missing.join(", ")}.
        </p>
      )}
    </div>
  );
}
