"use client";

import { useState, useTransition } from "react";
import {
  importBulkAthletesAction,
  previewBulkAthletesAction,
  type BulkAthletePreview,
} from "@/lib/actions/athletes";
import { BULK_TEMPLATE_CSV } from "@/lib/roster/bulk-import";
import { LEVELS } from "@/lib/constants";

const TEMPLATE_HREF = `data:text/csv;charset=utf-8,${encodeURIComponent(BULK_TEMPLATE_CSV)}`;

export function BulkUploadForm() {
  const [open, setOpen] = useState(false);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<BulkAthletePreview | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    setCsv(null);
    setFileName("");
    setPreview(null);
  }

  if (!open) {
    return (
      <button
        type="button"
        className="btn"
        onClick={() => {
          setOpen(true);
          setResult(null);
        }}
      >
        Bulk upload
      </button>
    );
  }

  return (
    <div className="card" style={{ padding: "1.1rem 1.25rem", marginBottom: "1.25rem" }}>
      <h2 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.4rem" }}>Bulk upload athletes</h2>
      <p style={{ fontSize: "0.78rem", color: "var(--text-mute)", marginBottom: "0.75rem" }}>
        Upload a CSV with a <strong>Name</strong> column (or <strong>First Name</strong> and{" "}
        <strong>Last Name</strong>), a <strong>Level</strong> column ({LEVELS.join(", ")}) and an
        optional <strong>Performance</strong> column. Export it from Excel or Google Sheets with
        &quot;Save as CSV&quot;. Names already on the roster are skipped.{" "}
        <a href={TEMPLATE_HREF} download="athlete-upload-template.csv" style={{ textDecoration: "underline" }}>
          Download a template
        </a>
        .
      </p>

      <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.75rem" }}>
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={pending}
          onChange={(e) => {
            const file = e.target.files?.[0];
            setResult(null);
            if (!file) return reset();
            startTransition(async () => {
              const text = await file.text();
              setCsv(text);
              setFileName(file.name);
              setPreview(await previewBulkAthletesAction(text));
            });
          }}
        />
        <button
          type="button"
          className="btn"
          onClick={() => {
            reset();
            setOpen(false);
          }}
        >
          Close
        </button>
      </div>

      {pending && !preview && <p style={{ fontSize: "0.8rem", color: "var(--text-mute)" }}>Reading {fileName || "file"}…</p>}

      {preview?.error && <p style={{ fontSize: "0.82rem", color: "var(--red)" }}>{preview.error}</p>}

      {preview && !preview.error && (
        <div>
          <p style={{ fontSize: "0.8rem", color: "var(--text-mute)", marginBottom: "0.6rem" }}>
            {preview.toAdd.length} to add · {preview.alreadyOnRoster.length} already on the roster ·{" "}
            {preview.problems.length} with problems. Nothing is added until you confirm.
          </p>

          {preview.toAdd.length > 0 && (
            <table className="data-table" style={{ fontSize: "0.8rem", marginBottom: "1rem" }}>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Name</th>
                  <th>Level</th>
                  <th>Performance</th>
                </tr>
              </thead>
              <tbody>
                {preview.toAdd.map((r) => (
                  <tr key={r.line}>
                    <td style={{ color: "var(--text-mute)" }}>{r.line}</td>
                    <td style={{ fontWeight: 600 }}>{r.name}</td>
                    <td>{r.level}</td>
                    <td>{r.mph > 0 ? r.mph : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {preview.problems.length > 0 && (
            <div style={{ marginBottom: "0.9rem" }}>
              <h3 style={{ fontSize: "0.85rem", fontWeight: 700, marginBottom: "0.3rem" }}>Skipped — fix in the file and re-upload</h3>
              {preview.problems.map((p) => (
                <div key={p.line} style={{ fontSize: "0.8rem", color: "var(--red)" }}>
                  Row {p.line} · {p.name}: {p.problem}
                </div>
              ))}
            </div>
          )}

          {preview.alreadyOnRoster.length > 0 && (
            <p style={{ fontSize: "0.78rem", color: "var(--text-mute)", marginBottom: "0.9rem" }}>
              Already on the roster: {preview.alreadyOnRoster.map((a) => a.name).join(", ")}
            </p>
          )}

          {preview.toAdd.length > 0 && csv && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await importBulkAthletesAction(csv);
                  if (res.error) {
                    setResult(res.error);
                    return;
                  }
                  setResult(`Added ${res.added} athlete${res.added === 1 ? "" : "s"}.`);
                  reset();
                })
              }
            >
              {pending ? "Adding…" : `Add ${preview.toAdd.length} athlete${preview.toAdd.length === 1 ? "" : "s"}`}
            </button>
          )}
        </div>
      )}

      {result && <p style={{ fontSize: "0.82rem", marginTop: "0.6rem" }}>{result}</p>}
    </div>
  );
}
