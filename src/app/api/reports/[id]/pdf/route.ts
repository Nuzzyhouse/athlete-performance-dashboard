import { NextRequest, NextResponse } from "next/server";
import puppeteer from "puppeteer";
import { requireUser } from "@/lib/authz";
import { buildReportInput } from "@/lib/reports/build";
import { renderReportHtml, reportFileName } from "@/lib/reports/render-html";

export const maxDuration = 60;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();

  const { id } = await params;
  const input = await buildReportInput(id);
  if (!input) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // No pdfHref: the on-screen toolbar is left out of the PDF.
  const html = renderReportHtml(input);

  const browser = await puppeteer.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "Letter",
      printBackground: true,
      margin: { top: "0.4in", bottom: "0.4in", left: "0.3in", right: "0.3in" },
    });

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${reportFileName(input)}.pdf"`,
      },
    });
  } finally {
    await browser.close();
  }
}
