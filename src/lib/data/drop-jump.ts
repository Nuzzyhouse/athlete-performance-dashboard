import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { summarizeDj, type DjSnapshot } from "@/lib/reports/snapshot-mapping";
import { getProfiles, getRecentTests, getTenant, getTrials, isValdConfigured } from "@/lib/vald/client";
import { normalizeName } from "@/lib/vald/mapping";

export interface DropJumpRow extends DjSnapshot {
  athleteId: string;
  athleteName: string;
}

export interface DropJumpData {
  rows: DropJumpRow[];
  /** Active athletes who have a drop jump in VALD that could not be read. */
  missing: string[];
  error: string | null;
}

const ALL_TIME = "2015-01-01T00:00:00Z";
const CONCURRENCY = 8;

// The sync only imports CMJs, so the latest drop jump per person has to be found in
// VALD's full test history. That takes several seconds, hence the hour's cache.
const getLatestDropJumps = unstable_cache(
  async (tenantId: string) => {
    const [profiles, tests] = await Promise.all([getProfiles(tenantId), getRecentTests(tenantId, ALL_TIME)]);
    const nameById = new Map(profiles.map((p) => [p.profileId, normalizeName(`${p.givenName} ${p.familyName}`)]));
    const latest: Record<string, { testId: string; date: string }> = {};
    for (const t of tests) {
      const name = nameById.get(t.profileId);
      if (t.testType !== "DJ" || !name) continue;
      // Keyed by name, like the report, so duplicate profiles count as one person.
      if (!latest[name] || t.recordedDateUtc > latest[name].date) {
        latest[name] = { testId: t.testId, date: t.recordedDateUtc };
      }
    }
    return latest;
  },
  ["latest-drop-jumps"],
  { revalidate: 3_600 },
);

const getDjSummary = unstable_cache(
  async (tenantId: string, testId: string, date: string) => summarizeDj(date, await getTrials(tenantId, testId)),
  ["dj-summary"],
  { revalidate: 86_400 },
);

/** RSI, ground contact time and jump height from each active athlete's latest drop jump. */
export async function getDropJumpData(): Promise<DropJumpData> {
  if (!isValdConfigured()) {
    return { rows: [], missing: [], error: "VALD is not connected, so there is no drop jump data to show." };
  }

  const athletes = await prisma.athlete.findMany({
    where: { archived: false },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  let tenantId: string;
  let latest: Record<string, { testId: string; date: string }>;
  try {
    tenantId = (await getTenant()).id;
    latest = await getLatestDropJumps(tenantId);
  } catch (err) {
    console.error("Drop jump: VALD lookup failed", err);
    return { rows: [], missing: [], error: "Couldn't reach VALD. Reload the page to try again." };
  }

  const queue = athletes.flatMap((athlete) => {
    const test = latest[normalizeName(athlete.name)];
    return test ? [{ athlete, test }] : [];
  });

  const rows: DropJumpRow[] = [];
  const missing: string[] = [];
  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const { athlete, test } = queue[next++];
      let dj: DjSnapshot | null = null;
      try {
        dj = await getDjSummary(tenantId, test.testId, test.date);
      } catch (err) {
        console.error(`Drop jump: could not read VALD test ${test.testId}`, err);
      }
      if (dj && (dj.rsi !== null || dj.contactTimeMs !== null || dj.jumpHeightCm !== null)) {
        rows.push({ athleteId: athlete.id, athleteName: athlete.name, ...dj });
      } else {
        missing.push(athlete.name);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  rows.sort((a, b) => (b.rsi ?? -1) - (a.rsi ?? -1) || a.athleteName.localeCompare(b.athleteName));
  return { rows, missing: missing.sort(), error: null };
}
