import { prisma } from "@/lib/prisma";
import { getReportSnapshot } from "@/lib/reports/snapshot";
import type { ReportInput } from "@/lib/reports/render-html";

/** Everything the report renderer needs for one athlete, or null if there's no such athlete. */
export async function buildReportInput(athleteId: string): Promise<Omit<ReportInput, "pdfHref"> | null> {
  const athlete = await prisma.athlete.findUnique({ where: { id: athleteId }, select: { name: true } });
  if (!athlete) return null;

  let snapshot;
  try {
    snapshot = await getReportSnapshot(athlete.name);
  } catch (err) {
    // VALD down or unreachable: still render the report (empty), with the reason on screen.
    snapshot = {
      testDate: null,
      cmj: null,
      dj: null,
      nordic: null,
      hip: null,
      warnings: [`Couldn't reach VALD: ${err instanceof Error ? err.message : "request failed"}`],
    };
  }
  return { athleteName: athlete.name, snapshot, generatedAt: new Date() };
}
