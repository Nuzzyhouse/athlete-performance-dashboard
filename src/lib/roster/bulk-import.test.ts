import { describe, expect, it } from "vitest";
import { BULK_TEMPLATE_CSV, parseBulkAthletes, parseCsv, parseLevel } from "./bulk-import";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF and a BOM", () => {
    expect(parseCsv('﻿Name,Level\r\n"Doe, Jane",D1\r\n"Say ""Hi""",D2')).toEqual([
      ["Name", "Level"],
      ["Doe, Jane", "D1"],
      ['Say "Hi"', "D2"],
    ]);
  });
});

describe("parseLevel", () => {
  it("accepts common spellings", () => {
    expect(parseLevel("d1")).toBe("D1");
    expect(parseLevel("Division II")).toBe("D2");
    expect(parseLevel("HS")).toBe("High School");
    expect(parseLevel("high-school")).toBe("High School");
    expect(parseLevel("Juco")).toBe("JUCO");
    expect(parseLevel("Varsity")).toBeNull();
  });
});

describe("parseBulkAthletes", () => {
  it("reads the template", () => {
    const r = parseBulkAthletes(BULK_TEMPLATE_CSV);
    expect(r.error).toBeUndefined();
    expect(r.rows.map(({ name, level, mph }) => [name, level, mph])).toEqual([
      ["Jane Doe", "D1", 0],
      ["John Smith", "High School", 18.5],
    ]);
  });

  it("joins first and last name columns and ignores extra columns", () => {
    const r = parseBulkAthletes("Last Name,First Name,Email,Level\nDoe,Jane,j@x.com,d2\n");
    expect(r.rows[0]).toMatchObject({ name: "Jane Doe", level: "D2" });
  });

  it("reports bad rows by line and keeps the good ones", () => {
    const r = parseBulkAthletes("Name,Level,MPH\nA One,D1,\n,D1,\nB Two,Varsity,\nC Three,D3,fast\nA one,D2,\n\nD Four,Pro,20\n");
    expect(r.rows.map((x) => [x.name, x.line])).toEqual([["A One", 2], ["D Four", 8]]);
    expect(r.problems.map((p) => [p.line, p.problem])).toEqual([
      [3, "Missing name"],
      [4, 'Unknown level "Varsity"'],
      [5, 'Performance "fast" isn\'t a number'],
      [6, "Listed twice in this file"],
    ]);
  });

  it("explains a missing column", () => {
    expect(parseBulkAthletes("Athlete\nJane\n").error).toMatch(/Level/);
    expect(parseBulkAthletes("Level\nD1\n").error).toMatch(/Name/);
    expect(parseBulkAthletes("Name,Level\n").error).toMatch(/at least one athlete/);
  });
});
