import Link from "next/link";
import { getDropJumpData } from "@/lib/data/drop-jump";
import { toClubISODate } from "@/lib/dates";

export async function DropJumpList() {
  const { rows, missing, error } = await getDropJumpData();

  if (error || (rows.length === 0 && missing.length === 0)) {
    return (
      <p style={{ fontSize: "0.85rem", color: "var(--text-mute)" }}>
        {error ?? "No one on the active roster has a drop jump in VALD yet."}
      </p>
    );
  }

  return (
    <div>
      <p style={{ fontSize: "0.82rem", color: "var(--text-mute)", marginBottom: "0.75rem" }}>
        Each athlete&apos;s latest drop jump in VALD, averaged across trials and sorted by RSI. Athletes without a drop
        jump aren&apos;t listed.
      </p>
      {rows.length > 0 && (
        <div style={{ maxHeight: 480, overflowY: "auto" }}>
          <table className="data-table" style={{ fontSize: "0.82rem" }}>
            <thead>
              <tr>
                <th>Athlete</th>
                <th>RSI (m/s)</th>
                <th>Ground Contact (ms)</th>
                <th>Jump Height (cm)</th>
                <th>Tested</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.athleteId}>
                  <td>
                    <Link href={`/athletes/${r.athleteId}`} style={{ fontWeight: 600 }} prefetch={false}>
                      {r.athleteName}
                    </Link>
                  </td>
                  <td style={{ fontWeight: 700 }}>{r.rsi?.toFixed(2) ?? "—"}</td>
                  <td>{r.contactTimeMs?.toFixed(0) ?? "—"}</td>
                  <td>{r.jumpHeightCm?.toFixed(1) ?? "—"}</td>
                  <td style={{ color: "var(--text-mute)" }}>{toClubISODate(new Date(r.date))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {missing.length > 0 && (
        <p style={{ fontSize: "0.78rem", color: "var(--text-mute)", marginTop: "0.75rem" }}>
          No drop jump data could be read for: {missing.join(", ")}.
        </p>
      )}
    </div>
  );
}
