"use client";

"use client";

import Link from "next/link";
import { useState } from "react";
import type { CanSaleTransaction, CanSalesReport } from "@/lib/reports/can-sales";
import { formatRupiah } from "@/lib/reports/data";
import { cardClass, IllustrationNotice } from "./shared";

type Props = {
  reports: CanSalesReport[];
  selectedPeriodId: string;
};

const controlClass =
  "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2.5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-brand";

const transactionHeadings = [
  "No.",
  "Tanggal",
  "Uraian",
  "Jumlah Kaleng",
  "Harga Jual Satuan",
  "Pemasukan",
  "Pengeluaran",
  "Saldo",
];

const typeLabels: Record<CanSaleTransaction["type"], string> = {
  collection: "Pengumpulan",
  sale: "Penjualan",
  expense: "Pengeluaran",
};

const demoTitle = "DEMONSTRASI - Laporan Jual Beli Kaleng";
const demoNotice = "Data ilustrasi, bukan laporan keuangan resmi LAZISNU Kabupaten Pati.";

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const countFormatter = new Intl.NumberFormat("id-ID");

// Calendar date only, so the day never shifts with the viewer's time zone.
const formatDate = (iso: string) =>
  dateFormatter.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
const formatCans = (value: number) => `${countFormatter.format(value)} kaleng`;

const statusLabel = (status: CanSalesReport["status"]) =>
  status === "published" ? "Dipublikasikan (demo)" : "Draf (demo)";

const summaryOf = (report: CanSalesReport) => [
  { label: "Saldo Awal", value: report.openingBalance },
  { label: "Total Pemasukan", value: report.income },
  { label: "Total Pengeluaran", value: report.expense },
  { label: "Saldo Akhir", value: report.closingBalance },
];

const activityOf = ({ activity }: CanSalesReport) => [
  { label: "Kaleng Terkumpul", value: formatCans(activity.cansCollected) },
  { label: "Kaleng Terjual", value: formatCans(activity.cansSold) },
  { label: "Hasil Penjualan", value: formatRupiah(activity.saleProceeds) },
];

const fileName = (report: CanSalesReport, extension: string) =>
  `demonstrasi-laporan-jual-beli-kaleng-${report.periodId}.${extension}`;

async function downloadExcel(report: CanSalesReport) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const money = '\"Rp\"#,##0;-\"Rp\"#,##0';
  const number = "#,##0";

  const summary = workbook.addWorksheet("Demo Ringkasan");
  summary.addRow([`${demoTitle} ${report.label}`]).font = { bold: true, size: 14 };
  summary.addRow([demoNotice]).font = { italic: true };
  summary.addRow([]);
  for (const item of summaryOf(report)) summary.addRow([item.label, item.value]);
  summary.addRow([]);
  for (const item of activityOf(report)) summary.addRow([item.label, item.value]);
  summary.getColumn(1).width = 28;
  summary.getColumn(2).width = 25;
  for (const row of summary.getRows(4, 4) ?? []) row.getCell(2).numFmt = money;

  const sheet = workbook.addWorksheet("Demo Transaksi");
  sheet.addRow([`${demoTitle} ${report.label}`]).font = { bold: true, size: 14 };
  sheet.addRow([demoNotice]).font = { italic: true };
  sheet.addRow([]);
  const head = sheet.addRow([
    "No.",
    "Tanggal",
    "Uraian",
    "Jenis",
    "Kaleng Terkumpul",
    "Kaleng Terjual",
    "Harga Jual Satuan",
    "Pemasukan",
    "Pengeluaran",
    "Saldo",
  ]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006834" } };
  });
  sheet.columns = [8, 16, 42, 18, 20, 18, 20, 18, 18, 18].map((width) => ({ width }));

  report.transactions.forEach((item, index) => {
    const row = sheet.addRow([
      index + 1,
      new Date(`${item.date}T00:00:00Z`),
      item.description,
      typeLabels[item.type],
      item.cansCollected,
      item.cansSold,
      item.salePrice,
      item.income,
      item.expense,
      item.balance,
    ]);
    row.getCell(2).numFmt = "dd/mm/yyyy";
    for (const column of [5, 6]) row.getCell(column).numFmt = number;
    for (const column of [7, 8, 9, 10]) row.getCell(column).numFmt = money;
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

async function downloadPdf(report: CanSalesReport) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = { left: 12, right: 12, bottom: 16 };

  pdf.setFontSize(14);
  pdf.text(`${demoTitle} ${report.label}`, 12, 14);
  pdf.setFontSize(8);
  pdf.text(demoNotice, 12, 20);
  autoTable(pdf, {
    startY: 25,
    head: [[...summaryOf(report).map((item) => item.label), ...activityOf(report).map((item) => item.label)]],
    body: [[
      ...summaryOf(report).map((item) => formatRupiah(item.value)),
      ...activityOf(report).map((item) => item.value),
    ]],
    theme: "grid",
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8 },
    margin,
  });
  autoTable(pdf, {
    head: [[
      "No.",
      "Tanggal",
      "Uraian",
      "Jenis",
      "Kaleng terkumpul",
      "Kaleng terjual",
      "Harga satuan",
      "Pemasukan",
      "Pengeluaran",
      "Saldo",
    ]],
    body: report.transactions.map((item, index) => [
      String(index + 1),
      formatDate(item.date),
      item.description,
      typeLabels[item.type],
      countFormatter.format(item.cansCollected),
      countFormatter.format(item.cansSold),
      item.salePrice === null ? "-" : formatRupiah(item.salePrice),
      formatRupiah(item.income),
      formatRupiah(item.expense),
      formatRupiah(item.balance),
    ]),
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 7, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 19 },
      2: { cellWidth: 35 },
      3: { cellWidth: 19 },
      4: { cellWidth: 21 },
      5: { cellWidth: 21 },
      6: { cellWidth: 23 },
      7: { cellWidth: 24 },
      8: { cellWidth: 24 },
      9: { cellWidth: 24 },
    },
    margin,
  });
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.text(`DEMONSTRASI - bukan dokumen resmi. Halaman ${page} dari ${pages}`, 12, 202);
  }
  pdf.save(fileName(report, "pdf"));
}

function Downloads({ report }: { report: CanSalesReport }) {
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
      <p className="text-xs text-muted">Berisi ringkasan aktivitas dan seluruh transaksi periode ini.</p>
      <p role="alert" className="text-sm font-semibold text-ink">{error}</p>
    </div>
  );
}

function Archive({ reports, selectedPeriodId }: { reports: CanSalesReport[]; selectedPeriodId: string }) {
  const years = [...new Set(reports.map((report) => report.periodId.slice(0, 4)))];

  return (
    <nav aria-labelledby="can-sales-archive" className={`${cardClass} min-w-0`}>
      <h2 id="can-sales-archive" className="font-heading text-lg font-bold text-ink">
        Arsip Bulanan (Demo)
      </h2>
      <div className="mt-4 flex max-h-96 flex-col gap-5 overflow-y-auto p-1">
        {years.map((year) => (
          <section key={year} aria-labelledby={`can-sales-year-${year}`}>
            <h3 id={`can-sales-year-${year}`} className="mb-2 text-sm font-bold text-muted">
              {year}
            </h3>
            <ul className="flex flex-col gap-2">
              {reports.filter((report) => report.periodId.startsWith(year)).map((item) => {
                const active = item.periodId === selectedPeriodId;
                return (
                  <li key={item.periodId}>
                    <Link
                      href={`/laporan/jual-beli-kaleng/${item.periodId}`}
                      aria-current={active ? "page" : undefined}
                      className={`block rounded-lg border px-4 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-brand ${active ? "border-brand bg-brand text-white" : "border-line text-ink hover:bg-brand-soft"}`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <li className="rounded-2xl border border-line bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="mt-3 break-words font-heading text-2xl font-extrabold text-brand-dark">
        {value}
      </p>
      <p className="mt-2 text-xs text-muted">Data ilustrasi</p>
    </li>
  );
}

function Comparison({ data, selectedId }: { data: CanSalesReport[]; selectedId: string }) {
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

function Transactions({ report }: { report: CanSalesReport }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const needle = query.trim().toLocaleLowerCase("id-ID");
  const invalidRange = start !== "" && end !== "" && start > end;
  const dates = report.transactions.map((item) => item.date.slice(0, 10)).sort();

  // The number is the position in the full report, so it stays stable while filtering.
  const rows = report.transactions
    .map((item, index) => ({ ...item, number: index + 1 }))
    .filter((item) => {
      const date = item.date.slice(0, 10);
      return (
        (type === "" || item.type === type) &&
        (start === "" || date >= start) &&
        (end === "" || date <= end) &&
        `${item.description} ${typeLabels[item.type]} ${date} ${formatDate(date)}`
          .toLocaleLowerCase("id-ID")
          .includes(needle)
      );
    });

  return (
    <section aria-labelledby="can-sales-transactions" className={`${cardClass} min-w-0`}>
      <h2 id="can-sales-transactions" className="font-heading text-xl font-bold text-ink">
        Rincian Transaksi (Demo)
      </h2>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Cari transaksi
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Uraian, jenis, atau tanggal"
            className={controlClass}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted">
          Jenis transaksi
          <select
            value={type}
            onChange={(event) => setType(event.target.value)}
            className={controlClass}
          >
            <option value="">Semua jenis</option>
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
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
        <table className="w-full min-w-[1000px] text-left text-sm">
          <caption className="sr-only">
            Transaksi Jual Beli Kaleng periode {report.label} (data ilustrasi)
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
                <td className="whitespace-nowrap px-4 py-3">
                  <span className="block">Terkumpul: {formatCans(item.cansCollected)}</span>
                  <span className="block">Terjual: {formatCans(item.cansSold)}</span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {item.salePrice === null ? "-" : formatRupiah(item.salePrice)}
                </td>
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

export function CanSalesDetail({ reports, selectedPeriodId }: Props) {
  const report = reports.find((item) => item.periodId === selectedPeriodId);

  if (!report) {
    return <p className={`${cardClass} text-muted`}>Laporan periode ini belum tersedia.</p>;
  }

  // Six periods ending at the selected one, oldest to newest.
  const chartData = reports
    .filter((item) => item.periodId <= report.periodId)
    .sort((a, b) => a.periodId.localeCompare(b.periodId))
    .slice(-6);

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
          <SummaryCard key={item.label} label={item.label} value={formatRupiah(item.value)} />
        ))}
      </ul>

      <ul aria-label="Ringkasan aktivitas kaleng" className="grid gap-4 md:grid-cols-3">
        {activityOf(report).map((item) => (
          <SummaryCard key={item.label} {...item} />
        ))}
      </ul>

      <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
        <Comparison data={chartData} selectedId={report.periodId} />
        <Archive reports={reports} selectedPeriodId={report.periodId} />
      </div>

      <Transactions key={report.periodId} report={report} />
    </div>
  );
}
