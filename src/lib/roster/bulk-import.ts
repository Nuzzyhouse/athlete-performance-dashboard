import { LEVELS } from "@/lib/constants";

// Bulk athlete upload: turns a CSV (exported from Excel, Google Sheets or VALD) into
// rows to add. Pure, so the browser can preview it and the server can re-check it.

export type Level = (typeof LEVELS)[number];

export interface BulkAthleteRow {
  name: string;
  level: Level;
  mph: number;
}

export interface BulkRowProblem {
  line: number; // 1-based line in the file, header included
  name: string;
  problem: string;
}

export interface BulkParseResult {
  rows: (BulkAthleteRow & { line: number })[];
  problems: BulkRowProblem[];
  /** Set when the file as a whole can't be used (empty, no name or level column). */
  error?: string;
}

export const BULK_TEMPLATE_CSV = "Name,Level,Performance\nJane Doe,D1,\nJohn Smith,High School,18.5\n";

/** Minimal RFC 4180 CSV: quoted fields, escaped quotes, commas/newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const HEADERS = {
  name: ["name", "athlete", "athlete name", "full name"],
  first: ["first name", "first", "given name", "firstname", "givenname"],
  last: ["last name", "last", "family name", "surname", "lastname", "familyname"],
  level: ["level", "competition level", "class"],
  mph: ["performance", "mph", "velocity", "max velocity", "performance metric"],
};

const LEVEL_ALIASES: Record<string, Level> = {
  pro: "Pro",
  professional: "Pro",
  d1: "D1",
  "d 1": "D1",
  "division 1": "D1",
  "division i": "D1",
  d2: "D2",
  "d 2": "D2",
  "division 2": "D2",
  "division ii": "D2",
  d3: "D3",
  "d 3": "D3",
  "division 3": "D3",
  "division iii": "D3",
  juco: "JUCO",
  "junior college": "JUCO",
  "high school": "High School",
  hs: "High School",
  highschool: "High School",
};

export function parseLevel(raw: string): Level | null {
  return LEVEL_ALIASES[norm(raw)] ?? null;
}

/** Collapses whitespace so "  Jane   Doe " is stored as "Jane Doe". */
function cleanName(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

export function parseBulkAthletes(text: string): BulkParseResult {
  // Keep each row's real line number (1-based) so problems point at the right spreadsheet row.
  const table = parseCsv(text)
    .map((cells, i) => ({ cells, line: i + 1 }))
    .filter((r) => r.cells.some((c) => c.trim() !== ""));
  if (table.length < 2) {
    return { rows: [], problems: [], error: "The file needs a header row and at least one athlete." };
  }

  const header = table[0].cells.map(norm);
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const iName = col(HEADERS.name);
  const iFirst = col(HEADERS.first);
  const iLast = col(HEADERS.last);
  const iLevel = col(HEADERS.level);
  const iMph = col(HEADERS.mph);

  if (iName < 0 && (iFirst < 0 || iLast < 0)) {
    return { rows: [], problems: [], error: 'Add a "Name" column (or "First Name" and "Last Name" columns).' };
  }
  if (iLevel < 0) {
    return { rows: [], problems: [], error: `Add a "Level" column (${LEVELS.join(", ")}).` };
  }

  const rows: BulkParseResult["rows"] = [];
  const problems: BulkRowProblem[] = [];
  const seen = new Set<string>();

  table.slice(1).forEach(({ cells, line }) => {
    const cell = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");
    const name = cleanName(iName >= 0 ? cell(iName) : `${cell(iFirst)} ${cell(iLast)}`);

    if (!name) {
      problems.push({ line, name: "(blank)", problem: "Missing name" });
      return;
    }
    const level = parseLevel(cell(iLevel));
    if (!level) {
      const raw = cell(iLevel);
      problems.push({ line, name, problem: raw ? `Unknown level "${raw}"` : "Missing level" });
      return;
    }
    const mphRaw = cell(iMph);
    const mph = mphRaw === "" ? 0 : Number(mphRaw);
    if (!Number.isFinite(mph) || mph < 0) {
      problems.push({ line, name, problem: `Performance "${mphRaw}" isn't a number` });
      return;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) {
      problems.push({ line, name, problem: "Listed twice in this file" });
      return;
    }
    seen.add(key);
    rows.push({ line, name, level, mph });
  });

  return { rows, problems };
}
