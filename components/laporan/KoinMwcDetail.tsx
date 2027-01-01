"use client";

import Link from "next/link";
import { useState } from "react";
import { formatRupiah } from "@/lib/reports/data";
import type { KoinMwcReport } from "@/lib/reports/koin-mwc";
import { cardClass, IllustrationNotice } from "./shared";

type Props = {
  reports: KoinMwcReport[];
  selectedPeriodId: string;
};

type Flow = "all" | "income" | "expense";

const demoTitle = "DEMONSTRASI - Laporan Koin MWC";
const demoNotice =
  "Data ilustrasi, bukan laporan keuangan resmi LAZISNU Kabupaten Pati.";

const controlClass =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-brand";

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

// Calendar date only, so the day never shifts with the viewer's time zone.
const toUtcDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const formatDate = (iso: string) => dateFormatter.format(toUtcDate(iso));

const summaryOf = (report: KoinMwcReport) => [
  { label: "Saldo Awal", value: report.openingBalance },
  { label: "Total Pemasukan", value: report.income },
  { label: "Total Pengeluaran", value: report.expense },
  { label: "Saldo Akhir", value: report.closingBalance },
];

const fileName = (report: KoinMwcReport, extension: string) =>
  `demonstrasi-laporan-koin-mwc-${report.periodId}.${extension}`;

async function downloadExcel(report: KoinMwcReport) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Demonstrasi Koin MWC");
  const money = '"Rp"#,##0;-"Rp"#,##0';

  sheet.columns = [{ width: 22 }, { width: 46 }, { width: 22 }, { width: 18 }, { width: 18 }, { width: 18 }];
  sheet.addRow([`${demoTitle} ${report.label}`]).font = { bold: true, size: 14 };
  sheet.addRow([demoNotice]).font = { italic: true };
  sheet.addRow([]);

  for (const item of summaryOf(report)) {
    const row = sheet.addRow([item.label, item.value]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).numFmt = money;
    row.getCell(2).alignment = { horizontal: "left" };
  }
  sheet.addRow([]);

  const head = sheet.addRow(["Tanggal", "Uraian", "Kategori", "Pemasukan", "Pengeluaran", "Saldo"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006834" } };
  });

  for (const item of report.transactions) {
    const row = sheet.addRow([
      toUtcDate(item.date),
      item.description,
      item.category,
      item.income,
      item.expense,
      item.balance,
    ]);
    row.getCell(1).numFmt = "dd/mm/yyyy";
    row.getCell(1).alignment = { horizontal: "left" };
    row.getCell(2).alignment = { wrapText: true, vertical: "top" };
    for (const column of [4, 5, 6]) row.getCell(column).numFmt = money;
  }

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

async function downloadPdf(report: KoinMwcReport) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

  pdf.setFontSize(15);
  pdf.text(`${demoTitle} ${report.label}`, 14, 16);
  pdf.setFontSize(9);
  pdf.text(demoNotice, 14, 23);

  autoTable(pdf, {
    startY: 28,
    head: [summaryOf(report).map((item) => item.label)],
    body: [summaryOf(report).map((item) => formatRupiah(item.value))],
    theme: "grid",
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 9 },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  autoTable(pdf, {
    head: [["Tanggal", "Uraian", "Kategori", "Pemasukan", "Pengeluaran", "Saldo"]],
    body: report.transactions.map((item) => [
      formatDate(item.date),
      item.description,
      item.category,
      formatRupiah(item.income),
      formatRupiah(item.expense),
      formatRupiah(item.balance),
    ]),
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 24 },
      3: { halign: "right", cellWidth: 34 },
      4: { halign: "right", cellWidth: 34 },
      5: { halign: "right", cellWidth: 34 },
    },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.text(`DEMONSTRASI - bukan dokumen resmi. Halaman ${page} dari ${pages}`, 14, 202);
  }

  pdf.save(fileName(report, "pdf"));
}

function Downloads({ report }: { report: KoinMwcReport }) {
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
      <p className="text-xs text-muted">Berisi ringkasan dan seluruh transaksi periode ini.</p>
      <p role="alert" className="text-sm font-semibold text-ink">
        {error}
      </p>
    </div>
  );
}

function Comparison({ data, selectedId }: { data: KoinMwcReport[]; selectedId: string }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.income, item.expense]));

  return (
    <figure className={`${cardClass} min-w-0`}>
      <figcaption className="font-heading text-lg font-bold text-ink">
        Pemasukan dan Pengeluaran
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
              { name: "Pemasukan", value: item.income, color: "bg-brand" },
              { name: "Pengeluaran", value: item.expense, color: "bg-accent" },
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

function Transactions({ report }: { report: KoinMwcReport }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [flow, setFlow] = useState<Flow>("all");

  const categories = [...new Set(report.transactions.map((item) => item.category))];
  const needle = query.trim().toLocaleLowerCase("id-ID");
  const rows = report.transactions.filter(
    (item) =>
      (category === "" || item.category === category) &&
      (flow === "all" || item[flow] > 0) &&
      `${item.description} ${item.category} ${formatDate(item.date)}`
        .toLocaleLowerCase("id-ID")
        .includes(needle),
  );

  return (
    <section aria-labelledby="koin-mwc-transactions" className={`${cardClass} min-w-0`}>
      <h2 id="koin-mwc-transactions" className="font-heading text-xl font-bold text-ink">
        Rincian Transaksi
      </h2>
      <div className="mt-5 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Cari transaksi
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Uraian, kategori, atau tanggal"
            className={controlClass}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Kategori
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={controlClass}
          >
            <option value="">Semua kategori</option>
            {categories.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-muted">
          Jenis
          <select
            value={flow}
            onChange={(event) => setFlow(event.target.value as Flow)}
            className={controlClass}
          >
            <option value="all">Semua jenis</option>
            <option value="income">Pemasukan</option>
            <option value="expense">Pengeluaran</option>
          </select>
        </label>
      </div>
      <p aria-live="polite" className="mt-4 text-sm text-muted">
        Menampilkan {rows.length} dari {report.transactions.length} transaksi.
      </p>
      <div
        role="region"
        aria-label="Tabel transaksi, dapat digeser ke samping"
        tabIndex={0}
        className="mt-3 max-w-full overflow-x-auto rounded-xl border border-line focus-visible:outline-2 focus-visible:outline-brand"
      >
        <table className="w-full min-w-[820px] text-left text-sm">
          <caption className="sr-only">
            Transaksi Koin MWC periode {report.label} (data ilustrasi)
          </caption>
          <thead className="bg-surface text-muted">
            <tr>
              {["No.", "Tanggal", "Uraian", "Kategori", "Pemasukan", "Pengeluaran", "Saldo"].map(
                (heading, index) => (
                  <th
                    key={heading}
                    scope="col"
                    className={`px-4 py-3 font-semibold ${index > 3 ? "text-right" : ""}`}
                  >
                    {heading}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-line text-ink">
            {rows.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="px-4 py-3">{report.transactions.findIndex((transaction) => transaction.id === item.id) + 1}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <time dateTime={item.date}>{formatDate(item.date)}</time>
                </td>
                <td className="px-4 py-3">{item.description}</td>
                <td className="px-4 py-3">{item.category}</td>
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
                <td colSpan={7} className="px-4 py-8 text-muted">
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

export function KoinMwcDetail({ reports, selectedPeriodId }: Props) {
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
            Status: Dipublikasikan (demo)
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
        <nav aria-labelledby="koin-mwc-archive" className={`${cardClass} min-w-0`}>
          <h2 id="koin-mwc-archive" className="font-heading text-lg font-bold text-ink">
            Arsip Bulanan
          </h2>
          <ul className="mt-4 flex max-h-96 flex-col gap-2 overflow-y-auto p-1">
            {reports.map((item) => {
              const active = item.periodId === report.periodId;
              return (
                <li key={item.periodId}>
                  <Link
                    href={`/laporan/koin-mwc/${item.periodId}`}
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

      <Transactions key={report.periodId} report={report} />
    </div>
  );
}
