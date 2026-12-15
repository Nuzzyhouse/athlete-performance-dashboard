import { prisma } from "@/lib/prisma";
import {
  getTenant,
  getProfiles,
  getRecentTests,
  getTrials,
  getNordBordTests,
  getForceFrameTests,
} from "@/lib/vald/client";
import { mapCmjTrialsToMetrics, normalizeName } from "@/lib/vald/mapping";
import { mapForceFrameTest, mapNordBordTest, type StrengthResult } from "@/lib/vald/strength-mapping";

export type SyncDevice = "ForceDecks" | "NordBord" | "ForceFrame";

export interface PreviewMatch {
  valdTestId: string;
  profileName: string;
  athleteId: string;
  athleteName: string;
  date: string;
  metrics: { pp: number; ppbm: number; ci: number; brfd: number; mrsi: number };
}

export interface StrengthPreviewMatch {
  valdTestId: string;
  profileName: string;
  athleteId: string;
  athleteName: string;
  date: string;
  results: StrengthResult[];
}

export interface PreviewUnmatched {
  valdTestId: string;
  profileName: string;
  date: string;
  device: SyncDevice;
}

export interface SyncPreview {
  matched: PreviewMatch[];
  strength: StrengthPreviewMatch[];
  unmatched: PreviewUnmatched[];
  /** A device whose API call failed (e.g. not licensed) — the rest of the sync still runs. */
  warnings: string[];
}

async function orWarn<T>(device: SyncDevice, fallback: T, fn: () => Promise<T>, warnings: string[]): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    warnings.push(`${device}: ${err instanceof Error ? err.message : "request failed"}`);
    return fallback;
  }
}

/**
 * Pulls recent ForceDecks CMJ, NordBord and ForceFrame tests from VALD, maps them, and
 * matches them to the roster by full name — but writes nothing. The Sync page always
 * shows this before any import happens.
 */
export async function buildSyncPreview(sinceISO: string): Promise<SyncPreview> {
  const tenant = await getTenant();
  const warnings: string[] = [];
  const [profiles, tests, nordbord, forceframe, roster, alreadyImported, strengthImported, dismissed] =
    await Promise.all([
      getProfiles(tenant.id),
      getRecentTests(tenant.id, sinceISO),
      orWarn("NordBord", [], () => getNordBordTests(tenant.id, sinceISO), warnings),
      orWarn("ForceFrame", [], () => getForceFrameTests(tenant.id, sinceISO), warnings),
      prisma.athlete.findMany({ select: { id: true, name: true } }),
      prisma.testEntry.findMany({ where: { valdTestId: { not: null } }, select: { valdTestId: true } }),
      prisma.strengthTest.findMany({ select: { valdTestId: true }, distinct: ["valdTestId"] }),
      prisma.dismissedTest.findMany({ select: { valdTestId: true } }),
    ]);

  const importedIds = new Set([...alreadyImported, ...strengthImported].map((t) => t.valdTestId));
  const dismissedIds = new Set(dismissed.map((d) => d.valdTestId));
  const profileById = new Map(profiles.map((p) => [p.profileId, p]));
  const rosterByNormalizedName = new Map(roster.map((a) => [normalizeName(a.name), a]));

  const cmjTests = tests.filter((t) => t.testType === "CMJ");

  const matched: PreviewMatch[] = [];
  const unmatched: PreviewUnmatched[] = [];

  for (const test of cmjTests) {
    if (importedIds.has(test.testId) || dismissedIds.has(test.testId)) continue;

    const profile = profileById.get(test.profileId);
    const profileName = profile ? `${profile.givenName} ${profile.familyName}`.trim() : test.profileId;

    // Check the (cheap, in-memory) roster match before the (expensive, rate-limited)
    // per-test trial fetch — a multi-year account often has far more historical
    // profiles than current roster athletes, and unmatched entries don't need metrics.
    const athlete = rosterByNormalizedName.get(normalizeName(profileName));
    if (!athlete) {
      unmatched.push({ valdTestId: test.testId, profileName, date: test.recordedDateUtc, device: "ForceDecks" });
      continue;
    }

    const trials = await getTrials(tenant.id, test.testId);
    const metrics = mapCmjTrialsToMetrics(trials);
    if (!metrics) continue;

    matched.push({
      valdTestId: test.testId,
      profileName,
      athleteId: athlete.id,
      athleteName: athlete.name,
      date: test.recordedDateUtc,
      metrics,
    });
  }

  // NordBord/ForceFrame carry their results inline — no per-test fetch. Paging by
  // modified date can repeat a boundary test, so dedupe by id.
  const strengthTests = new Map<string, { device: SyncDevice; profileId: string; date: string; results: StrengthResult[] }>();
  for (const t of nordbord) {
    strengthTests.set(t.testId, { device: "NordBord", profileId: t.profileId, date: t.testDateUtc, results: mapNordBordTest(t) });
  }
  for (const t of forceframe) {
    strengthTests.set(t.testId, { device: "ForceFrame", profileId: t.profileId, date: t.testDateUtc, results: mapForceFrameTest(t) });
  }

  const strength: StrengthPreviewMatch[] = [];
  for (const [testId, t] of strengthTests) {
    if (importedIds.has(testId) || dismissedIds.has(testId) || t.results.length === 0) continue;

    const profile = profileById.get(t.profileId);
    const profileName = profile ? `${profile.givenName} ${profile.familyName}`.trim() : t.profileId;
    const athlete = rosterByNormalizedName.get(normalizeName(profileName));
    if (!athlete) {
      unmatched.push({ valdTestId: testId, profileName, date: t.date, device: t.device });
      continue;
    }
    strength.push({ valdTestId: testId, profileName, athleteId: athlete.id, athleteName: athlete.name, date: t.date, results: t.results });
  }
  strength.sort((a, b) => (a.date < b.date ? 1 : -1));

  return { matched, strength, unmatched, warnings };
}

/** Writes previewed NordBord/ForceFrame tests. These don't touch the CMJ PRs or the
 * force-plate re-test clock. Re-importing the same test is a no-op. */
export async function importStrengthMatches(matches: StrengthPreviewMatch[]): Promise<number> {
  let imported = 0;
  for (const m of matches) {
    const athlete = await prisma.athlete.findUnique({ where: { id: m.athleteId }, select: { id: true } });
    if (!athlete || m.results.length === 0) continue;

    const { count } = await prisma.strengthTest.createMany({
      data: m.results.map((r) => ({
        athleteId: m.athleteId,
        date: new Date(m.date),
        valdTestId: m.valdTestId,
        device: r.device,
        test: r.test,
        position: r.position,
        direction: r.direction,
        leftMax: r.leftMax,
        rightMax: r.rightMax,
        leftAvg: r.leftAvg,
        rightAvg: r.rightAvg,
      })),
      skipDuplicates: true,
    });
    if (count > 0) imported++;
  }
  return imported;
}

/** Writes a previewed, coach-approved batch — a force-plate test always resets the
 * re-test clock and may raise PRs, but the date always comes from the test itself. */
export async function importMatches(matches: PreviewMatch[]): Promise<number> {
  let imported = 0;
  for (const m of matches) {
    const athlete = await prisma.athlete.findUnique({ where: { id: m.athleteId } });
    if (!athlete) continue;

    const date = new Date(m.date);

    await prisma.$transaction([
      prisma.testEntry.create({
        data: {
          athleteId: m.athleteId,
          date,
          isForcePlate: true,
          valdTestId: m.valdTestId,
          pp: m.metrics.pp,
          ppbm: m.metrics.ppbm,
          ci: m.metrics.ci,
          brfd: m.metrics.brfd,
          mrsi: m.metrics.mrsi,
        },
      }),
      prisma.athlete.update({
        where: { id: m.athleteId },
        data: {
          pp: Math.max(athlete.pp, m.metrics.pp),
          ppbm: Math.max(athlete.ppbm, m.metrics.ppbm),
          ci: Math.max(athlete.ci, m.metrics.ci),
          brfd: Math.max(athlete.brfd, m.metrics.brfd),
          mrsi: Math.max(athlete.mrsi, m.metrics.mrsi),
          lastTestedAt: !athlete.lastTestedAt || date > athlete.lastTestedAt ? date : athlete.lastTestedAt,
        },
      }),
    ]);
    imported++;
  }
  return imported;
}

export async function dismissUnmatched(valdTestId: string, profileName: string) {
  await prisma.dismissedTest.upsert({
    where: { valdTestId },
    update: {},
    create: { valdTestId, profileName },
  });
}

export interface DismissedTestRow {
  valdTestId: string;
  profileName: string;
  dismissedAt: Date;
}

export async function listDismissed(): Promise<DismissedTestRow[]> {
  return prisma.dismissedTest.findMany({ orderBy: { dismissedAt: "desc" } });
}

/** Reverses a dismissal — the test will resurface in the next preview if it still
 * doesn't match anything already imported. Does not touch VALD or any other data. */
export async function undismiss(valdTestId: string) {
  await prisma.dismissedTest.delete({ where: { valdTestId } });
}
