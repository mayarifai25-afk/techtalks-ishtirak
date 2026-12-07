
"use client";

import { Download } from "lucide-react";

type Props = {
  filename: string;
  headers: string[];
  rows: string[][];
  label: string;
};

function escapeCsv(value: string) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

export default function ExportCsvButton({
  filename,
  headers,
  rows,
  label,
}: Props) {
  function handleDownload() {
    const csvContent = [
      headers.map(escapeCsv).join(","),
      ...rows.map((row) => row.map(escapeCsv).join(",")),
    ].join("\r\n");

    // BOM helps Excel display Arabic correctly.
    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

   setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <button
      type="button"
      onClick={handleDownload}
      className="cx-btn ghost"
      aria-label={label}
      title={label}
    >
      <Download size={18} />
      {label}
    </button>
  );
}
