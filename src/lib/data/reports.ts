import { getActiveRosterWithAnalytics } from "@/lib/data/roster";

export interface ReportListRow {
  athleteId: string;
  athleteName: string;
  level: string;
  gap: number | null;
  category: string;
}

export async function getReportsList(): Promise<ReportListRow[]> {
  const { athletes, result } = await getActiveRosterWithAnalytics();
  return athletes
    .map((a) => {
      const analytics = result.athletes[a.id];
      return {
        athleteId: a.id,
        athleteName: a.name,
        level: a.level,
        gap: analytics.gap,
        category: analytics.category,
      };
    })
    .sort((a, b) => {
      if (a.gap === null && b.gap === null) return a.athleteName.localeCompare(b.athleteName);
      if (a.gap === null) return 1;
      if (b.gap === null) return -1;
      return a.gap - b.gap;
    });
}
