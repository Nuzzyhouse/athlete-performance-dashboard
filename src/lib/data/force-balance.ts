import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { forceBalance, type ForceBalance, type ForceStatus } from "@/lib/force-balance";
import { summarizeCmj, type CmjSnapshot } from "@/lib/reports/snapshot-mapping";
import { getTenant, getTrials, isValdConfigured } from "@/lib/vald/client";

export interface ForceBalanceRow extends ForceBalance {
  athleteId: string;
  athleteName: string;
  level: string;
  testDate: Date;
  concentricImpulse: number | null; // N·s, full concentric phase
  eccentricDurationMs: number | null;
}

export interface ForceBalanceData {
  rows: ForceBalanceRow[];
  /** Active athletes whose latest synced CMJ could not be read or lacks these metrics. */
  missing: string[];
  error: string | null;
}

const CONCURRENCY = 8;

// The sync doesn't store these metrics, so they come from VALD by test id, averaged
// across trials exactly as in the athlete report. A day's cache keeps the page from
// re-reading every athlete's test on each visit.
const getCmjSummary = unstable_cache(
  async (tenantId: string, testId: string, date: string) => summarizeCmj(date, await getTrials(tenantId, testId)),
  ["cmj-summary"],
  { revalidate: 86_400 },
);

const STATUS_ORDER: Record<ForceStatus, number> = { low: 0, middle: 1, high: 2 };

/** Concentric vs. eccentric peak force / BM from each active athlete's latest synced CMJ. */
export async function getForceBalanceData(): Promise<ForceBalanceData> {
  if (!isValdConfigured()) {
    return { rows: [], missing: [], error: "VALD is not connected, so there is no force data to show." };
  }

  const athletes = await prisma.athlete.findMany({
    where: { archived: false },
    select: {
      id: true,
      name: true,
      level: true,
      tests: {
        where: { isForcePlate: true, valdTestId: { not: null } },
        orderBy: { date: "desc" },
        take: 1,
        select: { date: true, valdTestId: true },
      },
    },
    orderBy: { name: "asc" },
  });
  const queue = athletes.flatMap((a) => {
    const test = a.tests[0];
    return test?.valdTestId ? [{ athlete: a, date: test.date, testId: test.valdTestId }] : [];
  });
  if (queue.length === 0) return { rows: [], missing: [], error: null };

  let tenantId: string;
  try {
    tenantId = (await getTenant()).id;
  } catch (err) {
    console.error("Force balance: VALD tenant lookup failed", err);
    return { rows: [], missing: [], error: "Couldn't reach VALD. Reload the page to try again." };
  }

  const rows: ForceBalanceRow[] = [];
  const missing: string[] = [];
  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const { athlete, date, testId } = queue[next++];
      let balance: ForceBalance | null = null;
      let cmj: CmjSnapshot | null = null;
      try {
        cmj = await getCmjSummary(tenantId, testId, date.toISOString());
        if (cmj.concentricPeakForceBm !== null && cmj.eccentricPeakForceBm !== null) {
          balance = forceBalance(cmj.concentricPeakForceBm, cmj.eccentricPeakForceBm);
        }
      } catch (err) {
        console.error(`Force balance: could not read VALD test ${testId}`, err);
      }
      if (cmj && balance) {
        rows.push({
          athleteId: athlete.id,
          athleteName: athlete.name,
          level: athlete.level,
          testDate: date,
          concentricImpulse: cmj.concentricImpulse,
          eccentricDurationMs: cmj.eccentricDurationMs,
          ...balance,
        });
      } else {
        missing.push(athlete.name);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  rows.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.concentric + a.eccentric - (b.concentric + b.eccentric) ||
      a.athleteName.localeCompare(b.athleteName),
  );
  return { rows, missing: missing.sort(), error: null };
}
