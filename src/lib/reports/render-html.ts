import { formatDateLong } from "@/lib/dates";
import type { ReportSnapshot } from "@/lib/reports/snapshot";
import type { HipDirection, LR } from "@/lib/reports/snapshot-mapping";

// The X3 individual performance report: a two-page document (results, then a metrics
// glossary) built from the athlete's latest VALD session. Layout and copy follow the
// club's report template; change the wording here.

const CLUB_NAME = "X3 Performance &amp; Physical Therapy";
const REPORT_SUBTITLE = "Summer Football — Individual Performance Report";

export interface ReportInput {
  athleteName: string;
  snapshot: ReportSnapshot;
  generatedAt: Date;
  /** Link for the on-screen "Download PDF" button; omitted inside the PDF itself. */
  pdfHref?: string;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const NO_DATA = `<span class="no-data">—</span>`;

function num(v: number | null, decimals: number): string {
  return v === null ? NO_DATA : v.toFixed(decimals);
}

function plain(v: number | null, decimals: number): string {
  return v === null ? "—" : v.toFixed(decimals);
}

function lrText(s: LR, decimals: number): string {
  return `${plain(s.left, decimals)} / ${plain(s.right, decimals)}`;
}

/** The report filename / title date, e.g. "December 15, 2026". */
export function reportDateLabel(input: Pick<ReportInput, "snapshot" | "generatedAt">): string {
  return formatDateLong(input.snapshot.testDate ?? input.generatedAt);
}

export function reportFileName(input: ReportInput): string {
  return `X3_Performance_Report_${input.athleteName.trim()}_${reportDateLabel(input)}`.replace(/[^A-Za-z0-9]/g, "_");
}

function metricCard(label: string, value: string, unit: string, sub?: string): string {
  return `<div class="metric-card">
      <div class="m-label">${label}</div>
      <div class="m-value">${value} <span class="m-unit">${unit}</span></div>
      ${sub ? `<div class="m-sub">${sub}</div>` : ""}
    </div>`;
}

function pairCard(label: string, unit: string, s: LR, decimals: number): string {
  return `<div class="pair-card">
      <div class="m-label">${label} <span class="m-unit">${unit}</span></div>
      <div class="pair-sides"><div class="side">
        <div class="side-label">L</div>
        <div class="side-value">${num(s.left, decimals)}</div>
      </div><div class="side">
        <div class="side-label">R</div>
        <div class="side-value">${num(s.right, decimals)}</div>
      </div></div>
    </div>`;
}

const EMPTY_LR: LR = { left: null, right: null };
const EMPTY_HIP: HipDirection = { output: EMPTY_LR, timeToPeak: EMPTY_LR, rfd: EMPTY_LR };

function hipBlock(title: string, d: HipDirection): string {
  return `<div class="ff-block">
      <div class="ff-block-title">${title}</div>
      <div class="pair-grid">
        ${pairCard("Output", "N", d.output, 0)}
        ${pairCard("Time to Peak Force", "s", d.timeToPeak, 2)}
        ${pairCard("RFD", "N/s", d.rfd, 0)}
      </div>
    </div>`;
}

/** Section subtitle, noting when that test wasn't done on the report's test date. */
function subtitle(text: string, sectionDate: string | null | undefined, reportDate: string): string {
  if (!sectionDate) return `${text} — no test on record`;
  const d = formatDateLong(sectionDate);
  return d === reportDate ? text : `${text} — tested ${d}`;
}

function summaryRow(metric: string, value: string, unit: string): string {
  return `
    <tr>
      <td>${metric}</td>
      <td class="t-val">${value}</td>
      <td class="t-unit">${unit}</td>
    </tr>
`;
}

function hipPosition(position: string | null): string {
  if (!position) return "";
  const p = position.replace(/^Hip AD\/AB\s*-\s*/i, "").trim();
  return p ? ` · ${esc(p)}` : "";
}

export function renderReportHtml(input: ReportInput): string {
  const { snapshot, pdfHref } = input;
  const name = esc(input.athleteName.trim());
  const reportDate = reportDateLabel(input);
  const testDate = snapshot.testDate ? reportDate : "—";
  const generated = formatDateLong(input.generatedAt);
  const { cmj, dj, nordic, hip } = snapshot;
  const abd = hip?.abduction ?? EMPTY_HIP;
  const add = hip?.adduction ?? EMPTY_HIP;
  const ratio = hip?.addAbdRatio ?? { both: null, left: null, right: null };

  const toolbar = `<div class="no-print toolbar">
    <button class="print-btn" onclick="window.print()">🖨 Print / Save as PDF</button>
    ${pdfHref ? `<a class="print-btn pdf-btn" href="${esc(pdfHref)}">⬇ Download PDF</a>` : ""}
  </div>
  ${
    snapshot.warnings.length
      ? `<div class="no-print warn-box">${snapshot.warnings.map((w) => `<div>${esc(w)}</div>`).join("")}</div>`
      : ""
  }`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>X3 Performance Report — ${name}</title>
<style>
${REPORT_CSS}
</style>
</head>
<body>

<!-- PAGE 1 — PERFORMANCE DATA -->
<div class="page">

  ${pdfHref !== undefined ? toolbar : ""}

  <div class="header">
    <div class="header-left">
      <h1>${CLUB_NAME}</h1>
      <h2>${REPORT_SUBTITLE}</h2>
    </div>
    <div class="header-right">
      Generated<br>
      <strong>${generated}</strong>
    </div>
  </div>

  <div class="athlete-card">
    <div class="athlete-field">
      <div class="f-label">Athlete</div>
      <div class="f-value red">${name}</div>
    </div>
    <div class="athlete-field">
      <div class="f-label">Date of Test</div>
      <div class="f-value">${testDate}</div>
    </div>
    <div class="athlete-field">
      <div class="f-label">Sport / Position</div>
      <div class="f-value">—</div>
    </div>
  </div>

  <div class="section">
    <div class="section-title">CMJ — VALD ForceDecks Data</div>
    <div class="section-subtitle">${subtitle("Force plate metrics — Countermovement Jump", cmj?.date, reportDate)}</div>
    <div class="metric-grid">
      ${metricCard("Concentric Impulse", num(cmj?.concentricImpulse ?? null, 1), "N·s")}
      ${metricCard("Eccentric Duration", num(cmj?.eccentricDurationMs ?? null, 0), "ms")}
      ${metricCard("Eccentric Peak Force / BM", num(cmj?.eccentricPeakForceBm ?? null, 1), "N/kg")}
      ${metricCard("Concentric Peak Force / BM", num(cmj?.concentricPeakForceBm ?? null, 1), "N/kg")}
      ${metricCard("CMJ Jump Height", num(cmj?.jumpHeightIn ?? null, 1), "in", "Flight Time")}
    </div>
  </div>

  <div class="section">
    <div class="section-title">DJ — VALD ForceDecks Data</div>
    <div class="section-subtitle">${subtitle("Force plate metrics — Drop Jump", dj?.date, reportDate)}</div>
    <div class="metric-grid">
      ${metricCard("Drop Jump Height", num(dj?.jumpHeightCm ?? null, 1), "cm", "Imp-Mom")}
      ${metricCard("Drop Jump RSI", num(dj?.rsi ?? null, 2), "m/s")}
      ${metricCard("Ground Contact Time", num(dj?.contactTimeMs ?? null, 0), "ms")}
    </div>
  </div>

  <div class="section">
    <div class="section-title">Nordic — Hamstring Strength</div>
    <div class="section-subtitle">${subtitle("Nordic hamstring curl — force output and time to peak force", nordic?.date, reportDate)}</div>
    <div class="pair-grid">
      ${pairCard("Output", "N", nordic?.output ?? EMPTY_LR, 0)}
      ${pairCard("Time to Peak Force", "s", nordic?.timeToPeak ?? EMPTY_LR, 2)}
    </div>
  </div>

  <div class="section">
    <div class="section-title">ForceFrame — Hip ABD / ADD</div>
    <div class="section-subtitle">${subtitle("Hip abduction &amp; adduction — left / right comparison", hip?.date, reportDate)}${hipPosition(hip?.position ?? null)}</div>
    <div class="ratio-card">
      <div class="r-label">ADD / ABD Ratio</div>
      <div class="r-value">${num(ratio.both, 2)}</div>
      <div class="r-sub">Hip adduction relative to abduction · L ${plain(ratio.left, 2)} · R ${plain(ratio.right, 2)}</div>
    </div>
    ${hipBlock("Hip Abduction (ABD)", abd)}
    ${hipBlock("Hip Adduction (ADD)", add)}
  </div>

  <div class="section">
    <div class="section-title">At-a-Glance Summary</div>
    <table class="summary-table">
      <thead>
        <tr><th>Metric</th><th>Result</th><th>Unit</th></tr>
      </thead>
      <tbody>${[
        summaryRow("CMJ — Concentric Impulse", plain(cmj?.concentricImpulse ?? null, 1), "N·s"),
        summaryRow("CMJ — Eccentric Duration", plain(cmj?.eccentricDurationMs ?? null, 0), "ms"),
        summaryRow("CMJ — Eccentric Peak Force/BM", plain(cmj?.eccentricPeakForceBm ?? null, 1), "N/kg"),
        summaryRow("CMJ — Concentric Peak Force/BM", plain(cmj?.concentricPeakForceBm ?? null, 1), "N/kg"),
        summaryRow("CMJ — Jump Height (VALD)", plain(cmj?.jumpHeightIn ?? null, 1), "in"),
        summaryRow("Drop Jump Height (VALD)", plain(dj?.jumpHeightCm ?? null, 1), "cm"),
        summaryRow("Drop Jump RSI (VALD)", plain(dj?.rsi ?? null, 2), "m/s"),
        summaryRow("Drop Jump Ground Contact Time", plain(dj?.contactTimeMs ?? null, 0), "ms"),
        summaryRow("Nordic — Output L / R", lrText(nordic?.output ?? EMPTY_LR, 0), "N"),
        summaryRow("Nordic — Time to Peak Force L / R", lrText(nordic?.timeToPeak ?? EMPTY_LR, 2), "s"),
        summaryRow("Hip ADD/ABD Ratio", plain(ratio.both, 2), ""),
        summaryRow("Hip ABD — Output L / R", lrText(abd.output, 0), "N"),
        summaryRow("Hip ABD — Time to Peak Force L / R", lrText(abd.timeToPeak, 2), "s"),
        summaryRow("Hip ABD — RFD L / R", lrText(abd.rfd, 0), "N/s"),
        summaryRow("Hip ADD — Output L / R", lrText(add.output, 0), "N"),
        summaryRow("Hip ADD — Time to Peak Force L / R", lrText(add.timeToPeak, 2), "s"),
        summaryRow("Hip ADD — RFD L / R", lrText(add.rfd, 0), "N/s"),
      ].join("")}</tbody>
    </table>
  </div>

  <div class="footer">
    <span><strong>${CLUB_NAME}</strong> — Confidential Athlete Report</span>
    <span>Athlete: ${name} &nbsp;|&nbsp; Test Date: ${testDate}</span>
  </div>

</div>

<!-- PAGE 2 — METRICS GLOSSARY -->
<div class="glossary-page page-break">

  <div class="header">
    <div class="header-left">
      <h1>${CLUB_NAME}</h1>
      <h2>Understanding Your Metrics</h2>
    </div>
    <div class="header-right">
      Athlete<br>
      <strong>${name}</strong>
    </div>
  </div>
${GLOSSARY_HTML}
  <div class="footer">
    <span><strong>${CLUB_NAME}</strong> — Metrics Reference Guide</span>
    <span>VALD ForceDecks / ForceFrame &nbsp;|&nbsp; Athlete: ${name}</span>
  </div>

</div>
</body>
</html>`;
}

const REPORT_CSS = `  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    font-family: Arial, Helvetica, sans-serif;
    background: #fff;
    color: #111;
    font-size: 13px;
    line-height: 1.5;
  }

  @media print {
    body { font-size: 11px; }
    .page { max-width: 100% !important; padding: 12px 20px !important; }
    .section { page-break-inside: avoid; }
    .no-print { display: none !important; }
    .page-break { page-break-before: always; }
  }

  .page {
    max-width: 920px;
    margin: 0 auto;
    padding: 30px 40px;
  }

  /* ── HEADER ── */
  .header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    border-bottom: 4px solid #c00;
    padding-bottom: 12px;
    margin-bottom: 20px;
  }
  .header-left h1 {
    font-size: 21px;
    font-weight: 900;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: #c00;
  }
  .header-left h2 {
    font-size: 12px;
    font-weight: 600;
    color: #555;
    margin-top: 3px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .header-right {
    text-align: right;
    font-size: 11px;
    color: #888;
    line-height: 1.6;
  }
  .header-right strong { color: #111; display: block; font-size: 12px; }

  /* ── ATHLETE CARD ── */
  .athlete-card {
    background: #111;
    color: #fff;
    border-radius: 4px;
    padding: 14px 24px;
    display: flex;
    gap: 48px;
    flex-wrap: wrap;
    margin-bottom: 26px;
    border-left: 5px solid #c00;
  }
  .athlete-field .f-label {
    font-size: 9px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #888;
    margin-bottom: 2px;
  }
  .athlete-field .f-value {
    font-size: 17px;
    font-weight: 800;
    color: #fff;
  }
  .athlete-field .f-value.red { color: #e03030; }

  /* ── SECTION ── */
  .section { margin-bottom: 28px; }
  .section-title {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: #fff;
    background: #111;
    padding: 5px 14px;
    margin-bottom: 6px;
    border-left: 4px solid #c00;
  }
  .section-subtitle {
    font-size: 9px;
    color: #999;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 12px;
    padding-left: 2px;
  }

  /* ── METRIC CARDS ── */
  .metric-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
    gap: 12px;
  }
  .metric-card {
    border: 1px solid #e0e0e0;
    border-top: 3px solid #c00;
    padding: 14px 16px;
    border-radius: 3px;
    background: #fafafa;
  }
  .metric-card .m-label {
    font-size: 9.5px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #777;
    margin-bottom: 6px;
    line-height: 1.4;
  }
  .metric-card .m-value {
    font-size: 26px;
    font-weight: 900;
    color: #111;
    line-height: 1.1;
  }
  .metric-card .m-sub {
    font-size: 9px;
    color: #bbb;
    margin-top: 4px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .m-unit { font-size: 12px; color: #999; font-weight: 400; }

  /* ── FORCEFRAME ── */
  .ratio-card {
    border: 1px solid #e0e0e0;
    border-top: 4px solid #111;
    border-radius: 3px;
    background: #fafafa;
    text-align: center;
    padding: 20px 20px;
    margin-bottom: 16px;
  }
  .ratio-card .r-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #777;
    font-weight: 700;
    margin-bottom: 8px;
  }
  .ratio-card .r-value {
    font-size: 48px;
    font-weight: 900;
    color: #c00;
    line-height: 1;
  }
  .ratio-card .r-sub {
    font-size: 9px;
    color: #bbb;
    margin-top: 8px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
  }

  .ff-block { margin-bottom: 18px; }
  .ff-block:last-child { margin-bottom: 0; }
  .ff-block-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #c00;
    margin-bottom: 8px;
    padding-bottom: 4px;
    border-bottom: 1px solid #eee;
  }
  .pair-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
  }
  .pair-card {
    border: 1px solid #e0e0e0;
    border-top: 3px solid #c00;
    border-radius: 3px;
    background: #fafafa;
    padding: 12px 16px 14px;
  }
  .pair-card .m-label {
    font-size: 9.5px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: #777;
    margin-bottom: 8px;
  }
  .pair-sides { display: flex; gap: 10px; }
  .side {
    flex: 1;
    text-align: center;
    background: #fff;
    border: 1px solid #eee;
    border-radius: 3px;
    padding: 8px 6px;
  }
  .side-label {
    font-size: 9px;
    font-weight: 700;
    color: #c00;
    letter-spacing: 0.1em;
    margin-bottom: 2px;
  }
  .side-value {
    font-size: 22px;
    font-weight: 900;
    color: #111;
    line-height: 1.15;
  }

  /* ── SUMMARY TABLE ── */
  .summary-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;
  }
  .summary-table th {
    background: #111;
    color: #fff;
    padding: 7px 14px;
    text-align: left;
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.07em;
  }
  .summary-table td {
    padding: 7px 14px;
    border-bottom: 1px solid #eee;
  }
  .summary-table tr:last-child td { border-bottom: none; }
  .summary-table tr:nth-child(even) td { background: #f7f7f7; }
  .t-val  { font-weight: 700; color: #c00; }
  .t-unit { color: #999; font-size: 11px; }

  /* ── GLOSSARY PAGE ── */
  .glossary-page {
    max-width: 920px;
    margin: 0 auto;
    padding: 30px 40px;
  }
  .glossary-intro {
    font-size: 12px;
    color: #444;
    line-height: 1.7;
    margin-bottom: 24px;
    padding: 14px 18px;
    border-left: 4px solid #c00;
    background: #fafafa;
  }
  .glossary-group { margin-bottom: 28px; }
  .glossary-group-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #fff;
    background: #111;
    padding: 5px 14px;
    margin-bottom: 14px;
    border-left: 4px solid #c00;
  }
  .glossary-item {
    display: grid;
    grid-template-columns: 220px 1fr;
    gap: 0;
    border-bottom: 1px solid #eee;
    padding: 14px 0;
    align-items: start;
    page-break-inside: avoid;
  }
  .glossary-item:last-child { border-bottom: none; }
  .glossary-term { padding-right: 20px; }
  .glossary-term .g-name {
    font-size: 12px;
    font-weight: 700;
    color: #111;
    margin-bottom: 3px;
  }
  .glossary-term .g-unit {
    font-size: 10px;
    color: #c00;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .glossary-def {
    font-size: 12px;
    color: #444;
    line-height: 1.65;
  }
  .glossary-def .g-highlight { font-weight: 700; color: #111; }
  .glossary-def .g-football {
    display: block;
    margin-top: 6px;
    font-size: 11px;
    color: #888;
    font-style: italic;
    padding-left: 10px;
    border-left: 2px solid #ddd;
  }

  /* ── CORRELATION BLOCK ── */
  .correlation-block {
    background: #fafafa;
    border: 1px solid #e0e0e0;
    border-top: 4px solid #c00;
    border-radius: 3px;
    padding: 22px 24px;
    margin-bottom: 28px;
  }
  .correlation-block .corr-title {
    font-size: 13px;
    font-weight: 900;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #111;
    margin-bottom: 4px;
  }
  .correlation-block .corr-subtitle {
    font-size: 10px;
    color: #c00;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    margin-bottom: 16px;
  }
  .correlation-block p {
    font-size: 12px;
    color: #333;
    line-height: 1.75;
    margin-bottom: 14px;
  }
  .correlation-block p:last-child { margin-bottom: 0; }
  .correlation-block strong { color: #111; font-weight: 700; }
  .correlation-block em { color: #c00; font-style: normal; font-weight: 700; }

  .scenario-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
    margin: 16px 0;
  }
  .scenario-card {
    padding: 14px 16px;
    border-radius: 3px;
    border: 1px solid #ddd;
    background: #fff;
  }
  .scenario-card.good  { border-left: 4px solid #111; }
  .scenario-card.warn  { border-left: 4px solid #c00; }
  .scenario-card .sc-label {
    font-size: 9.5px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin-bottom: 6px;
  }
  .scenario-card.good .sc-label { color: #111; }
  .scenario-card.warn .sc-label { color: #c00; }
  .scenario-card .sc-body {
    font-size: 11.5px;
    color: #444;
    line-height: 1.6;
  }

  .rsi-block {
    background: #111;
    color: #fff;
    border-radius: 3px;
    padding: 16px 20px;
    margin-top: 16px;
  }
  .rsi-block .rb-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #c00;
    margin-bottom: 10px;
  }
  .rsi-block p {
    font-size: 12px;
    color: #ccc;
    line-height: 1.7;
    margin-bottom: 10px;
  }
  .rsi-block p:last-child { margin-bottom: 0; }
  .rsi-block strong { color: #fff; }
  .rsi-block em { color: #e03030; font-style: normal; font-weight: 700; }

  /* ── MISC ── */
  .no-data { color: #ccc; font-style: italic; }
  .print-btn {
    display: block;
    margin: 0 auto 22px;
    padding: 10px 30px;
    background: #c00;
    color: #fff;
    border: none;
    border-radius: 3px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .print-btn:hover { background: #a00; }

  /* ── FOOTER ── */
  .footer {
    margin-top: 28px;
    border-top: 1px solid #ddd;
    padding-top: 10px;
    font-size: 10px;
    color: #aaa;
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px;
  }
  .footer strong { color: #c00; }

  /* ── ON-SCREEN TOOLBAR (dashboard only) ── */
  .toolbar { display: flex; gap: 10px; justify-content: center; margin-bottom: 22px; }
  .toolbar .print-btn { margin: 0; }
  .pdf-btn { background: #111; text-decoration: none; }
  .pdf-btn:hover { background: #333; }
  .warn-box {
    margin-bottom: 18px; padding: 10px 14px; font-size: 12px; color: #900;
    background: #fff4f4; border: 1px solid #f0c0c0; border-left: 4px solid #c00; border-radius: 3px;
  }`;

const GLOSSARY_HTML = `
  <div class="glossary-intro">
    The following metrics are captured using the <strong>VALD ForceDecks</strong> dual force plate system
    (Countermovement Jump and Drop Jump), the <strong>Nordic</strong> hamstring test, and the
    <strong>VALD ForceFrame</strong> for hip abduction and adduction. Each metric provides a window into a
    specific physical quality — from how much force you can produce, to how quickly you can produce it and
    how evenly it is distributed side to side. Together they paint a complete picture of lower-body power,
    stiffness, and muscular balance that directly drives on-field performance.
  </div>

  <!-- CMJ METRICS -->
  <div class="glossary-group">
    <div class="glossary-group-title">Countermovement Jump (CMJ) — VALD ForceDecks Metrics</div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Concentric Impulse</div>
        <div class="g-unit">N·s (Newton-seconds)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The total force applied against the ground during the upward (push-off) phase of the jump, multiplied by the time spent applying it. It represents the overall work done to propel the body into the air.
        <span class="g-football">Football relevance: A higher concentric impulse means more total force put into the ground on every drive, cut, or block — directly translating to acceleration out of a stance and the ability to move opponents.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Eccentric Duration</div>
        <div class="g-unit">ms (milliseconds)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The time spent in the downward (loading) phase before the jump. This reflects how long the athlete takes to load the hips, knees, and ankles before reversing direction.
        <span class="g-football">Football relevance: A shorter eccentric duration signals the ability to load and redirect quickly — critical for change of direction, reacting to a snap count, and absorbing contact before re-accelerating.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Eccentric Peak Force / BM</div>
        <div class="g-unit">N/kg (Newtons per kilogram)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The highest force produced while the body is moving downward, normalized to bodyweight. It indicates how forcefully the athlete brakes and controls the descent before exploding upward. Bodyweight normalization allows fair comparison across athletes of different sizes.
        <span class="g-football">Football relevance: High eccentric peak force reflects the ability to decelerate hard — essential for stopping, cutting, and absorbing blocks or tackles without losing balance or position.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Concentric Peak Force / BM</div>
        <div class="g-unit">N/kg (Newtons per kilogram)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The single highest force produced against the ground during the push-off phase, normalized to bodyweight. This is the peak expression of lower-body strength and power in the upward direction. Bodyweight normalization allows fair comparison across athletes of different sizes.
        <span class="g-football">Football relevance: This is raw lower-body power. It predicts the ability to drive through blockers, explode off the line, and win the leverage battle in the trenches. Because it is relative to bodyweight, a high value means the athlete is strong for their size.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">CMJ Jump Height</div>
        <div class="g-unit">in (inches) — Flight Time method</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How high the athlete's center of mass rises off the force plate, calculated from the time spent in the air. This is the end result of all the force metrics above working together.
        <span class="g-football">Football relevance: Jump height is the most visible indicator of lower-body explosiveness. It correlates strongly with first-step quickness, vertical force production in blocking and tackling, and overall athletic potential.</span>
      </div>
    </div>

  </div>

  <!-- DROP JUMP METRICS -->
  <div class="glossary-group">
    <div class="glossary-group-title">Drop Jump (DJ) — VALD ForceDecks Metrics</div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Drop Jump Height</div>
        <div class="g-unit">cm (Imp-Mom)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How high the athlete jumps after dropping from a set height and immediately rebounding off the ground. The Impulse-Momentum method calculates height from the force-time data, giving a precise reading independent of takeoff technique.
        <span class="g-football">Football relevance: Reflects reactive strength — the ability to absorb ground contact and immediately redirect force upward. This is the same quality used when planting and driving out of a cut or receiving a tackle and staying on your feet.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Ground Contact Time</div>
        <div class="g-unit">ms</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How long the athlete's feet stay on the ground between landing from the drop and taking off again. Shorter contact times mean the athlete absorbs and redirects force faster.
        <span class="g-football">Football relevance: Short ground contact is the signature of fast, reactive movers. It shows up when planting to cut, accelerating out of a stance, and recovering after contact.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Drop Jump RSI</div>
        <div class="g-unit">m/s (meters per second)</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The Reactive Strength Index (RSI) is calculated as Jump Height divided by Ground Contact Time. It rewards athletes who jump high <em>and</em> spend as little time on the ground as possible. A higher RSI = more height in less time = better reactive strength.
        <span class="g-football">Football relevance: RSI is directly tied to speed and agility. Athletes with high RSI are more "springy" — they bounce off the ground efficiently in every stride and direction change. It is one of the strongest predictors of sprint speed and agility performance.</span>
      </div>
    </div>

  </div>

  <!-- NORDIC METRICS -->
  <div class="glossary-group">
    <div class="glossary-group-title">Nordic — Hamstring Metrics</div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Output</div>
        <div class="g-unit">N</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The force the hamstrings produce while resisting the forward fall of the body during the Nordic curl. It is a direct expression of eccentric hamstring strength.
        <span class="g-football">Football relevance: Strong eccentric hamstrings are central to sprinting at top speed and to reducing hamstring strain risk when decelerating the swinging leg late in the stride.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Time to Peak Force</div>
        <div class="g-unit">s</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How long it takes the athlete to reach their highest force during the effort. A shorter time means force is organized and expressed more quickly.
        <span class="g-football">Football relevance: Sprinting and cutting leave very little time to produce force. Reaching peak force quickly is more representative of what the hamstrings are asked to do on the field.</span>
      </div>
    </div>

  </div>

  <!-- FORCEFRAME METRICS -->
  <div class="glossary-group">
    <div class="glossary-group-title">ForceFrame — Hip Abduction (ABD) &amp; Adduction (ADD) Metrics</div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">ADD / ABD Ratio</div>
        <div class="g-unit">Ratio</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> Hip adduction strength (moving the leg toward the midline) divided by hip abduction strength (moving the leg away from the midline), using peak force. It shows whether one side of the hip is considerably stronger than the other.
        <span class="g-football">Football relevance: Cutting, lateral movement, and driving off a planted foot all load the groin and outer hip. A significant imbalance in either direction can point to a need for targeted strengthening or rehab.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Output (L / R)</div>
        <div class="g-unit">N</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> The force produced by each leg during hip abduction and adduction, reported separately for the left (L) and right (R) sides.
        <span class="g-football">Football relevance: Comparing left to right shows whether one leg is doing more of the work in lateral and change-of-direction movements, which helps identify asymmetries before they become problems.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">Time to Peak Force (L / R)</div>
        <div class="g-unit">s</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How long each side takes to reach its peak force. A noticeable difference between left and right can show that one hip organizes force more slowly.
        <span class="g-football">Football relevance: Plant-and-cut actions are fast. The hip that reaches force sooner is better prepared to stabilize and redirect the body in those moments.</span>
      </div>
    </div>

    <div class="glossary-item">
      <div class="glossary-term">
        <div class="g-name">RFD (L / R)</div>
        <div class="g-unit">N/s</div>
      </div>
      <div class="glossary-def">
        <span class="g-highlight">What it measures:</span> How quickly each hip builds force. It reflects the ability to produce force rapidly rather than simply how much force can eventually be reached.
        <span class="g-football">Football relevance: Rapid force production at the hip supports quick changes of direction and the ability to stabilize under contact.</span>
      </div>
    </div>

  </div>

  <!-- CORRELATION SECTION -->
  <div class="correlation-block">
    <div class="corr-title">Concentric Impulse &amp; Eccentric Duration — Correlation Analysis</div>
    <div class="corr-subtitle">How these two metrics work together to reveal energy transfer efficiency</div>

    <p>
      <strong>Concentric Impulse</strong> identifies the efficiency of concentric output — how much force the athlete
      actually delivers during the push-off phase. <strong>Eccentric Duration</strong> identifies how quickly the
      loading process (force organization) takes place before that push-off occurs.
    </p>

    <p>
      When read <strong>together</strong>, these two metrics reveal the efficiency of energy transfer through the
      stretch-shortening cycle. A <em>low eccentric duration</em> paired with a <em>high concentric impulse</em>
      indicates that the athlete organizes force quickly and transfers it efficiently — the ideal combination
      in a controlled setting.
    </p>

    <p>When a disconnect exists between the two, it identifies where the primary training focus needs to be:</p>

    <div class="scenario-grid">
      <div class="scenario-card good">
        <div class="sc-label">✓ Efficient Pattern</div>
        <div class="sc-body">Low Eccentric Duration + High Concentric Impulse — quick force organization with efficient, maximal output. The athlete is loading and transferring energy effectively.</div>
      </div>
      <div class="scenario-card warn">
        <div class="sc-label">⚠ Disconnect — Focus: Concentric Output</div>
        <div class="sc-body">Low Eccentric Duration + Low Concentric Impulse — the athlete organizes quickly but cannot convert that loading into meaningful force. Focus shifts to building concentric strength and power.</div>
      </div>
      <div class="scenario-card warn">
        <div class="sc-label">⚠ Disconnect — Focus: Loading Speed</div>
        <div class="sc-body">High Concentric Impulse + Long Eccentric Duration — the athlete has strong output but takes too long to organize force. Focus shifts to improving the speed and efficiency of the loading process.</div>
      </div>
    </div>

    <div class="rsi-block">
      <div class="rb-title">Extending the Analysis: CMJ Efficiency → Drop Jump RSI</div>
      <p>
        The relationship between Concentric Impulse and Eccentric Duration on the CMJ can be directly correlated
        with <strong>Drop Jump RSI</strong> to deepen the analysis. An athlete with a <em>long eccentric duration</em>
        on the CMJ will most likely show a correspondingly <em>low RSI</em> on the Drop Jump, since the same
        inability to organize force quickly under load will be reflected in longer ground contact times.
      </p>
      <p>
        However, if an athlete demonstrates <strong>high efficiency between Concentric Impulse and Eccentric
        Duration on the CMJ</strong> — yet still produces a <em>low RSI on the Drop Jump</em> — this is a significant
        finding. It indicates one of two things: either the test needs to be re-administered to confirm the result,
        or there is a <strong>disconnect in the ability to reactively apply force</strong> that is specific to the
        Drop Jump context. This most commonly points to a <em>lack of ankle stiffness on ground contact</em> —
        the athlete cannot rapidly stiffen the ankle to transfer force efficiently through the foot and into the
        ground during a reactive landing.
      </p>
      <p>
        This finding can be used to identify the need for <strong>Physical Therapy intervention</strong> targeting
        ankle stability and stiffness, or to more closely direct training efforts toward building the reactive
        ankle reflex — progressing from controlled isometric holds through plyometric ankle stiffness drills
        until that reflex is established and RSI improves accordingly.
      </p>
    </div>
  </div>
`;
