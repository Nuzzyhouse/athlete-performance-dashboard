import {
  getForceFrameMetrics,
  getForceFrameTests,
  getNordBordMetrics,
  getNordBordTests,
  getProfiles,
  getRecentTests,
  getTenant,
  getTrials,
  isValdConfigured,
} from "@/lib/vald/client";
import { normalizeName } from "@/lib/vald/mapping";
import {
  latest,
  summarizeCmj,
  summarizeDj,
  summarizeHip,
  summarizeNordic,
  type CmjSnapshot,
  type DjSnapshot,
  type HipSnapshot,
  type NordicSnapshot,
} from "@/lib/reports/snapshot-mapping";

export interface ReportSnapshot {
  /** Most recent test date across every section, or null when nothing was found. */
  testDate: string | null;
  cmj: CmjSnapshot | null;
  dj: DjSnapshot | null;
  nordic: NordicSnapshot | null;
  hip: HipSnapshot | null;
  /** Why something is missing — not configured, no profile, a device API failed. */
  warnings: string[];
}

const EMPTY: Omit<ReportSnapshot, "warnings"> = { testDate: null, cmj: null, dj: null, nordic: null, hip: null };
const ALL_TIME = "2015-01-01T00:00:00Z";

async function settle<T>(label: string, warnings: string[], fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    warnings.push(`${label}: ${err instanceof Error ? err.message : "request failed"}`);
    return null;
  }
}

/**
 * Reads the athlete's latest CMJ, drop jump, Nordic and hip AD/AB tests straight from
 * VALD (matched by full name, like the sync). Live rather than from the database
 * because the report needs metrics the sync doesn't store, e.g. time to peak force.
 */
export async function getReportSnapshot(athleteName: string): Promise<ReportSnapshot> {
  const warnings: string[] = [];
  if (!isValdConfigured()) {
    return { ...EMPTY, warnings: ["VALD is not connected, so there is no test data to show."] };
  }

  const tenant = await getTenant();
  const profiles = await getProfiles(tenant.id);
  const target = normalizeName(athleteName);
  const profileIds = profiles
    .filter((p) => normalizeName(`${p.givenName} ${p.familyName}`) === target)
    .map((p) => p.profileId);
  if (profileIds.length === 0) {
    return { ...EMPTY, warnings: [`No VALD profile is named "${athleteName.trim()}".`] };
  }

  const perProfile = <T>(fn: (id: string) => Promise<T[]>) =>
    Promise.all(profileIds.map(fn)).then((lists) => lists.flat());

  const [forceDecks, nordbord, forceframe] = await Promise.all([
    settle("ForceDecks", warnings, () => perProfile((id) => getRecentTests(tenant.id, ALL_TIME, id))),
    settle("NordBord", warnings, () => perProfile((id) => getNordBordTests(tenant.id, ALL_TIME, id))),
    settle("ForceFrame", warnings, () => perProfile((id) => getForceFrameTests(tenant.id, ALL_TIME, id))),
  ]);

  const cmjTest = latest((forceDecks ?? []).filter((t) => t.testType === "CMJ"), (t) => t.recordedDateUtc);
  const djTest = latest((forceDecks ?? []).filter((t) => t.testType === "DJ"), (t) => t.recordedDateUtc);
  const nordicTest = latest(
    (nordbord ?? []).filter((t) => t.testTypeName.trim().toLowerCase() === "nordic"),
    (t) => t.testDateUtc,
  );
  const hipTest = latest(
    (forceframe ?? []).filter((t) => t.testTypeName.trim().toLowerCase() === "hip ad/ab"),
    (t) => t.testDateUtc,
  );

  const [cmjTrials, djTrials, nordicMetrics, hipMetrics] = await Promise.all([
    cmjTest ? settle("CMJ trials", warnings, () => getTrials(tenant.id, cmjTest.testId)) : null,
    djTest ? settle("Drop jump trials", warnings, () => getTrials(tenant.id, djTest.testId)) : null,
    nordicTest ? settle("NordBord metrics", warnings, () => getNordBordMetrics(tenant.id, nordicTest.testId)) : null,
    hipTest ? settle("ForceFrame metrics", warnings, () => getForceFrameMetrics(tenant.id, hipTest.testId)) : null,
  ]);

  const snapshot: ReportSnapshot = {
    testDate: null,
    cmj: cmjTest && cmjTrials ? summarizeCmj(cmjTest.recordedDateUtc, cmjTrials) : null,
    dj: djTest && djTrials ? summarizeDj(djTest.recordedDateUtc, djTrials) : null,
    nordic: nordicTest ? summarizeNordic(nordicTest, nordicMetrics) : null,
    hip: hipTest ? summarizeHip(hipTest, hipMetrics) : null,
    warnings,
  };
  snapshot.testDate = latest(
    [snapshot.cmj, snapshot.dj, snapshot.nordic, snapshot.hip].filter((s) => s !== null).map((s) => s.date),
    (d) => d,
  );
  return snapshot;
}
