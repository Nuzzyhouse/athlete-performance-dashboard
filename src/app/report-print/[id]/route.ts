import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authz";
import { buildReportInput } from "@/lib/reports/build";
import { renderReportHtml } from "@/lib/reports/render-html";

// Each report reads the athlete's latest session live from VALD (several requests).
export const maxDuration = 60;

/** The report as a standalone HTML page — its own print styles and page break apply. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();

  const { id } = await params;
  const input = await buildReportInput(id);
  if (!input) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const html = renderReportHtml({ ...input, pdfHref: `/api/reports/${encodeURIComponent(id)}/pdf` });
  return new NextResponse(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
