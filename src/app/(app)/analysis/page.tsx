import { Suspense } from "react";
import { getAnalysisData } from "@/lib/data/analysis";
import { QuadrantChart } from "@/components/analysis/quadrant-chart";
import { DropJumpList } from "@/components/analysis/drop-jump-list";
import { ForceBalance } from "@/components/analysis/force-balance";
import { Leaderboards } from "@/components/analysis/leaderboards";
import { BiggestMovers } from "@/components/analysis/biggest-movers";

export default async function AnalysisPage() {
  const { quadrant, leaderboards, movers } = await getAnalysisData();

  return (
    <div>
      <h1 style={{ fontSize: "1.4rem", fontWeight: 700, marginBottom: "1.5rem" }}>Analysis</h1>

      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
        <div className="card" style={{ padding: "1.25rem" }}>
          <h2 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.75rem" }}>
            Peak Power/BW vs. mRSI
          </h2>
          <QuadrantChart data={quadrant} />
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <h2 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.75rem" }}>
            CMJ: Concentric vs. Eccentric Peak Force/BM
          </h2>
          {/* Reads VALD, so it streams in rather than holding up the rest of the page. */}
          <Suspense
            fallback={
              <p style={{ fontSize: "0.85rem", color: "var(--text-mute)" }}>Loading force data from VALD…</p>
            }
          >
            <ForceBalance />
          </Suspense>
        </div>

        <div className="card" style={{ padding: "1.25rem" }}>
          <h2 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.75rem" }}>Drop Jump</h2>
          <Suspense
            fallback={
              <p style={{ fontSize: "0.85rem", color: "var(--text-mute)" }}>Loading drop jump data from VALD…</p>
            }
          >
            <DropJumpList />
          </Suspense>
        </div>

        <Leaderboards
          needsAttention={leaderboards.needsAttention}
          overperforming={leaderboards.overperforming}
        />

        <BiggestMovers mph={movers.mph} pp={movers.pp} />
      </div>
    </div>
  );
}
