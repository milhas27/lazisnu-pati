"use client";

import Link from "next/link";
import { useState } from "react";
import { formatRupiah } from "@/lib/reports/data";
import type { DisasterProgram, DisasterReport } from "@/lib/reports/disaster-donations";
import { cardClass, IllustrationNotice } from "./shared";

type Props = {
  reports: DisasterReport[];
  selectedPeriodId: string;
};

const demoTitle = "DEMONSTRASI - Laporan Donasi Bencana";
const demoNotice =
  "Data ilustrasi, bukan laporan keuangan resmi LAZISNU Kabupaten Pati. Nominal, tanggal, program, dan status hanya contoh.";

const controlClass =
  "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2.5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-brand";

const transactionHeadings = [
  "No.",
  "Tanggal",
  "Uraian",
  "Program",
  "Pemasukan",
  "Pengeluaran",
  "Saldo",
];

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Calendar date only, so the day never shifts with the viewer's time zone.
const toUtcDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const formatDate = (iso: string) => dateFormatter.format(toUtcDate(iso));

const statusLabel = (status: DisasterReport["status"]) =>
  status === "published" ? "Dipublikasikan (demo)" : "Draf (demo)";

const summaryOf = (report: DisasterReport) => [
  { label: "Saldo Awal", value: report.openingBalance },
  { label: "Total Donasi Masuk", value: report.income },
  { label: "Total Penyaluran", value: report.expense },
  { label: "Saldo Akhir", value: report.closingBalance },
];

const fileName = (report: DisasterReport, extension: string) =>
  `demonstrasi-laporan-donasi-bencana-${report.periodId}.${extension}`;

async function downloadExcel(report: DisasterReport) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const money = '"Rp"#,##0;-"Rp"#,##0';

  // Every sheet carries the demo title and disclaimer, so none can be read as official.
  function addSheet(name: string, widths: number[]) {
    const sheet = workbook.addWorksheet(name, {
      pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToHeight: 0 },
    });
    sheet.columns = widths.map((width) => ({ width }));
    sheet.addRow([`${demoTitle} ${report.label}`]).font = { bold: true, size: 14 };
    sheet.addRow([demoNotice]).font = { italic: true };
    sheet.addRow([]);
    return sheet;
  }

  function addHead(sheet: ReturnType<typeof addSheet>, headings: string[]) {
    const head = sheet.addRow(headings);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006834" } };
    });
  }

  const summary = addSheet("Demo Ringkasan", [28, 24]);
  summary.addRow(["Status laporan", statusLabel(report.status)]);
  for (const item of summaryOf(report)) {
    const row = summary.addRow([item.label, item.value]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).numFmt = money;
    row.getCell(2).alignment = { horizontal: "left" };
  }

  const programs = addSheet("Demo Program", [44, 70, 32]);
  addHead(programs, ["Nama Kegiatan", "Tujuan", "Status Penyaluran"]);
  for (const program of report.programs) {
    const row = programs.addRow([program.name, program.purpose, program.disbursementStatus]);
    row.alignment = { wrapText: true, vertical: "top" };
  }

  const sheet = addSheet("Demo Transaksi", [6, 14, 48, 40, 18, 18, 18]);
  addHead(sheet, transactionHeadings);
  report.transactions.forEach((item, index) => {
    const row = sheet.addRow([
      index + 1,
      toUtcDate(item.date),
      item.description,
      item.program,
      item.income,
      item.expense,
      item.balance,
    ]);
    row.alignment = { wrapText: true, vertical: "top" };
    row.getCell(2).numFmt = "dd/mm/yyyy";
    for (const column of [5, 6, 7]) row.getCell(column).numFmt = money;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(report, "xlsx");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadPdf(report: DisasterReport) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = { left: 14, right: 14, bottom: 16 };

  pdf.setFontSize(15);
  pdf.text(`${demoTitle} ${report.label}`, 14, 16);
  pdf.setFontSize(9);
  pdf.text(demoNotice, 14, 23);
  pdf.text(`Status laporan: ${statusLabel(report.status)}`, 14, 29);

  autoTable(pdf, {
    startY: 34,
    head: [summaryOf(report).map((item) => item.label)],
    body: [summaryOf(report).map((item) => formatRupiah(item.value))],
    theme: "grid",
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 9 },
    margin,
  });

  autoTable(pdf, {
    head: [["Nama Kegiatan", "Tujuan", "Status Penyaluran"]],
    body: report.programs.map((program) => [
      program.name,
      program.purpose,
      program.disbursementStatus,
    ]),
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8, overflow: "linebreak" },
    columnStyles: { 0: { cellWidth: 70 }, 2: { cellWidth: 55 } },
    margin,
  });

  autoTable(pdf, {
    head: [transactionHeadings],
    body: report.transactions.map((item, index) => [
      String(index + 1),
      formatDate(item.date),
      item.description,
      item.program,
      formatRupiah(item.income),
      formatRupiah(item.expense),
      formatRupiah(item.balance),
    ]),
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 11 },
      1: { cellWidth: 23 },
      4: { halign: "right", cellWidth: 32 },
      5: { halign: "right", cellWidth: 32 },
      6: { halign: "right", cellWidth: 32 },
    },
    margin,
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.text(`DEMONSTRASI - bukan dokumen resmi. Halaman ${page} dari ${pages}`, 14, 202);
  }

  pdf.save(fileName(report, "pdf"));
}

function Downloads({ report }: { report: DisasterReport }) {
  const [busy, setBusy] = useState<"Excel" | "PDF" | null>(null);
  const [error, setError] = useState("");

  async function run(format: "Excel" | "PDF") {
    setBusy(format);
    setError("");
    try {
      await (format === "Excel" ? downloadExcel(report) : downloadPdf(report));
    } catch {
      setError(`File ${format} demonstrasi gagal dibuat. Silakan coba lagi.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => run("Excel")}
          className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
        >
          {busy === "Excel" ? "Menyiapkan Excel..." : "Unduh Excel (Demo)"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => run("PDF")}
          className="rounded-lg border border-brand bg-white px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
        >
          {busy === "PDF" ? "Menyiapkan PDF..." : "Unduh PDF (Demo)"}
        </button>
      </div>
      <p className="text-xs text-muted">
        Berisi ringkasan, program, dan seluruh transaksi periode ini.
      </p>
      <p role="alert" className="text-sm font-semibold text-ink">
        {error}
      </p>
    </div>
  );
}

function Comparison({ data, selectedId }: { data: DisasterReport[]; selectedId: string }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.income, item.expense]));

  return (
    <figure className={`${cardClass} min-w-0`}>
      <figcaption className="font-heading text-lg font-bold text-ink">
        Donasi Masuk dan Penyaluran
      </figcaption>
      <p className="mt-2 text-sm text-muted">
        {data.length} bulan hingga periode terpilih (data ilustrasi).
      </p>
      <ul className="mt-6 flex flex-col gap-4">
        {data.map((item) => (
          <li
            key={item.periodId}
            className={`rounded-xl p-3 ${item.periodId === selectedId ? "bg-brand-soft" : ""}`}
          >
            <p className="text-sm font-bold text-ink">{item.label}</p>
            {[
              { name: "Donasi masuk", value: item.income, color: "bg-brand" },
              { name: "Penyaluran", value: item.expense, color: "bg-accent" },
            ].map((bar) => (
              <div key={bar.name} className="mt-2">
                <div className="flex flex-wrap justify-between gap-x-3 text-xs">
                  <span className="text-muted">{bar.name}</span>
                  <span className="font-semibold text-ink">{formatRupiah(bar.value)}</span>
                </div>
                <div aria-hidden="true" className="mt-1 h-2.5 rounded-full bg-line/60">
                  <div
                    className={`h-full rounded-full ${bar.color}`}
                    style={{ width: `${(bar.value / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Programs({ programs }: { programs: DisasterProgram[] }) {
  return (
    <section aria-labelledby="disaster-programs" className={`${cardClass} min-w-0`}>
      <h2 id="disaster-programs" className="font-heading text-xl font-bold text-ink">
        Program dan Kegiatan (Demo)
      </h2>
      {programs.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Belum ada program pada periode ini.</p>
      ) : (
        <ul className="mt-5 grid gap-4 md:grid-cols-2">
          {programs.map((program) => (
            <li key={program.id} className="min-w-0 rounded-xl border border-line bg-surface p-4">
              <h3 className="break-words font-bold text-ink">{program.name}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{program.purpose}</p>
              <p className="mt-3 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-dark">
                Status penyaluran: {program.disbursementStatus}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Transactions({ report }: { report: DisasterReport }) {
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const programNames = [...new Set(report.transactions.map((item) => item.program))];
  const needle = query.trim().toLocaleLowerCase("id-ID");
  const invalidRange = start !== "" && end !== "" && start > end;
  const dates = report.transactions.map((item) => item.date.slice(0, 10)).sort();

  // The number is the position in the full report, so it stays stable while filtering.
  const rows = report.transactions
    .map((item, index) => ({ ...item, number: index + 1 }))
    .filter((item) => {
      const date = item.date.slice(0, 10);
      return (
        (program === "" || item.program === program) &&
        (start === "" || date >= start) &&
        (end === "" || date <= end) &&
        `${item.description} ${item.program} ${date} ${formatDate(date)}`
          .toLocaleLowerCase("id-ID")
          .includes(needle)
      );
    });

  return (
    <section aria-labelledby="disaster-transactions" className={`${cardClass} min-w-0`}>
      <h2 id="disaster-transactions" className="font-heading text-xl font-bold text-ink">
        Rincian Transaksi (Demo)
      </h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Cari transaksi
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Uraian, program, atau tanggal"
            className={controlClass}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Program
          <select
            value={program}
            onChange={(event) => setProgram(event.target.value)}
            className={controlClass}
          >
            <option value="">Semua program</option>
            {programNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Dari tanggal
          <input
            type="date"
            value={start}
            min={dates[0]}
            max={dates.at(-1)}
            onChange={(event) => setStart(event.target.value)}
            aria-invalid={invalidRange}
            className={controlClass}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Sampai tanggal
          <input
            type="date"
            value={end}
            min={dates[0]}
            max={dates.at(-1)}
            onChange={(event) => setEnd(event.target.value)}
            aria-invalid={invalidRange}
            className={controlClass}
          />
        </label>
      </div>
      <p aria-live="polite" className="mt-4 text-sm text-muted">
        {invalidRange
          ? "Tanggal awal tidak boleh melewati tanggal akhir."
          : `Menampilkan ${rows.length} dari ${report.transactions.length} transaksi.`}
      </p>
      <div
        role="region"
        aria-label="Tabel transaksi, dapat digeser"
        tabIndex={0}
        className="mt-3 max-h-[32rem] max-w-full overflow-auto rounded-xl border border-line focus-visible:outline-2 focus-visible:outline-brand"
      >
        <table className="w-full min-w-[900px] text-left text-sm">
          <caption className="sr-only">
            Transaksi Donasi Bencana periode {report.label} (data ilustrasi)
          </caption>
          <thead className="sticky top-0 bg-surface text-muted">
            <tr>
              {transactionHeadings.map((heading, index) => (
                <th
                  key={heading}
                  scope="col"
                  className={`px-4 py-3 font-semibold ${index > 3 ? "text-right" : ""}`}
                >
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-ink">
            {rows.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="px-4 py-3">{item.number}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <time dateTime={item.date}>{formatDate(item.date)}</time>
                </td>
                <td className="px-4 py-3">{item.description}</td>
                <td className="px-4 py-3">{item.program}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-brand">
                  {formatRupiah(item.income)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {formatRupiah(item.expense)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                  {formatRupiah(item.balance)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={transactionHeadings.length} className="px-4 py-8 text-muted">
                  Tidak ada transaksi yang sesuai.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DisasterDonationDetail({ reports, selectedPeriodId }: Props) {
  const index = reports.findIndex((item) => item.periodId === selectedPeriodId);
  const report = reports[index];

  if (!report) {
    return <p className={`${cardClass} text-muted`}>Laporan periode ini belum tersedia.</p>;
  }

  // Reports arrive newest first; the chart reads oldest to newest.
  const chartData = reports.slice(index, index + 6).reverse();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <IllustrationNotice />

      <div className={`${cardClass} flex flex-col gap-5 md:flex-row md:items-center md:justify-between`}>
        <div>
          <p className="text-sm text-muted">Periode laporan</p>
          <h2 className="mt-1 font-heading text-2xl font-extrabold text-ink">{report.label}</h2>
          <p className="mt-2 inline-block rounded-full bg-brand-soft px-3 py-1 text-sm font-semibold text-brand-dark">
            Status: {statusLabel(report.status)}
          </p>
        </div>
        <Downloads key={report.periodId} report={report} />
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryOf(report).map((item) => (
          <li key={item.label} className="rounded-2xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-muted">{item.label}</p>
            <p className="mt-3 break-words font-heading text-2xl font-extrabold text-brand-dark">
              {formatRupiah(item.value)}
            </p>
            <p className="mt-2 text-xs text-muted">Data ilustrasi</p>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <Comparison data={chartData} selectedId={report.periodId} />
        <nav aria-labelledby="disaster-archive" className={`${cardClass} min-w-0`}>
          <h2 id="disaster-archive" className="font-heading text-lg font-bold text-ink">
            Arsip Bulanan (Demo)
          </h2>
          <ul className="mt-4 flex max-h-96 flex-col gap-2 overflow-y-auto p-1">
            {reports.map((item) => {
              const active = item.periodId === report.periodId;
              return (
                <li key={item.periodId}>
                  <Link
                    href={`/laporan/donasi-bencana/${item.periodId}`}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-lg border px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-brand ${
                      active
                        ? "border-brand bg-brand text-white"
                        : "border-line text-ink hover:bg-brand-soft"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      <Programs programs={report.programs} />

      <Transactions key={report.periodId} report={report} />
    </div>
  );
}
