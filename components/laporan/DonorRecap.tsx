"use client";

"use client";

import { useState } from "react";
import { formatRupiah } from "@/lib/reports/data";
import type { DonorRecapDataset } from "@/lib/reports/donor-recap";
import { cardClass, IllustrationNotice } from "./shared";

// Privasi: komponen ini hanya boleh menampilkan dan mengekspor angka agregat per kelompok.
// Setiap kolom dipilih satu per satu; jangan menyalin objek data mentah ke UI atau berkas.

type PeriodData = DonorRecapDataset["periods"][number];
type MonthData = DonorRecapDataset["monthlyTrend"][number];
type AggregateRow = PeriodData["rows"][number];

type TableRow = {
  displayName: string;
  type: string;
  donorCount: number;
  transactionCount: number;
  totalContribution: number;
  category: string;
  lastPeriodId: string;
  lastPeriod: string;
};

type SortKey =
  | "displayName"
  | "type"
  | "donorCount"
  | "transactionCount"
  | "totalContribution"
  | "category"
  | "lastPeriod";

type SortDirection = "asc" | "desc";

type SummaryItem = { label: string; value: number; money?: boolean; note: string };

type ExportData = {
  periodId: string;
  periodLabel: string;
  categoryLabel: string;
  searchApplied: boolean;
  sortText: string;
  summary: SummaryItem[];
  rows: TableRow[];
};

const PAGE_SIZE = 10;

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: "displayName", label: "Nama / Identitas Publik" },
  { key: "type", label: "Jenis Donatur" },
  { key: "donorCount", label: "Jumlah Donatur", numeric: true },
  { key: "transactionCount", label: "Jumlah transaksi", numeric: true },
  { key: "totalContribution", label: "Total kontribusi", numeric: true },
  { key: "category", label: "Kategori" },
  { key: "lastPeriod", label: "Periode terakhir" },
];

const typeLabels: Record<AggregateRow["donorType"], string> = {
  individu: "Individu",
  lembaga: "Lembaga",
};

const demoTitle = "DEMONSTRASI - Rekapitulasi Donatur";
const demoNotice =
  "Data ilustrasi, bukan laporan resmi LAZISNU Kabupaten Pati. Nama demo hanya ditampilkan bila persetujuan publikasi diberikan; tidak ada kontak atau data pribadi lainnya.";
const overlapNotice =
  "Jumlah donatur per kategori dapat tumpang tindih sehingga tidak boleh dijumlahkan.";

const controlClass =
  "w-full min-w-0 rounded-lg border border-line bg-white px-3 py-2.5 font-medium text-ink focus-visible:outline-2 focus-visible:outline-brand";
const fieldClass = "flex min-w-0 flex-col gap-1.5 text-sm font-semibold text-muted";
const outlineButtonClass =
  "rounded-lg border border-brand bg-white px-4 py-2.5 text-sm font-semibold text-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50";

const countFormatter = new Intl.NumberFormat("id-ID");
const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const chartMonthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  timeZone: "UTC",
});

const isYearId = (id: string) => /^\d{4}$/.test(id);
const isMonthId = (id: string) => /^\d{4}-\d{2}$/.test(id);

function formatPeriodId(id: string) {
  if (isMonthId(id)) return monthFormatter.format(new Date(`${id}-01T00:00:00Z`));
  if (isYearId(id)) return `Tahun ${id}`;
  return id === "all" ? "Semua periode" : "-";
}

function formatChartMonth(id: string) {
  return chartMonthFormatter.format(new Date(`${id}-01T00:00:00Z`));
}

const formatValue = (item: SummaryItem) =>
  item.money ? formatRupiah(item.value) : countFormatter.format(item.value);

function summaryOf(period: PeriodData, categoryId: string): SummaryItem[] {
  const category = period.categories.find((item) => item.categoryId === categoryId);
  const typeCount = (type: AggregateRow["donorType"]) =>
    period.rows
      .filter((row) => row.categoryId === categoryId && row.donorType === type)
      .reduce((sum, row) => sum + row.donorCount, 0);
  const scope = categoryId ? "Kategori terpilih" : "Seluruh kategori";

  return [
    {
      label: "Total Donatur",
      value: categoryId ? (category?.donorCount ?? 0) : period.totalDonors,
      note: scope,
    },
    {
      label: "Donatur Individu",
      value: categoryId ? typeCount("individu") : period.individualDonors,
      note: scope,
    },
    {
      label: "Donatur Lembaga",
      value: categoryId ? typeCount("lembaga") : period.organizationDonors,
      note: scope,
    },
    {
      label: "Total Kontribusi",
      value: categoryId ? (category?.contribution ?? 0) : period.totalContribution,
      money: true,
      note: `${countFormatter.format(
        categoryId ? (category?.transactionCount ?? 0) : period.transactionCount,
      )} transaksi`,
    },
    // Donatur baru dan aktif tidak tersedia per kategori.
    { label: "Donatur Baru", value: period.newDonors, note: "Seluruh kategori" },
    { label: "Donatur Aktif", value: period.activeDonors, note: "Seluruh kategori" },
  ];
}

const toTableRow = (row: AggregateRow): TableRow => ({
  displayName: row.displayName,
  type: typeLabels[row.donorType],
  donorCount: row.donorCount,
  transactionCount: row.transactionCount,
  totalContribution: row.totalContribution,
  category: row.categoryLabel,
  lastPeriodId: row.lastDonationPeriod,
  lastPeriod: formatPeriodId(row.lastDonationPeriod),
});

function compareRows(a: TableRow, b: TableRow, key: SortKey) {
  // Periode diurutkan menurut ID agar kronologis, bukan menurut nama bulan.
  if (key === "lastPeriod") return a.lastPeriodId.localeCompare(b.lastPeriodId);
  const first = a[key];
  const second = b[key];
  return typeof first === "number" && typeof second === "number"
    ? first - second
    : String(first).localeCompare(String(second), "id-ID");
}

function trendFor(months: MonthData[], periodId: string) {
  const sorted = [...months].sort((a, b) => a.periodId.localeCompare(b.periodId));
  if (isYearId(periodId)) return sorted.filter((item) => item.periodId.startsWith(`${periodId}-`));
  return sorted.filter((item) => !isMonthId(periodId) || item.periodId <= periodId).slice(-6);
}

const tableHeadings = ["No.", ...columns.map((column) => column.label)];
const fileName = (periodId: string, extension: string) =>
  `demonstrasi-rekap-donatur-agregat-${periodId}.${extension}`;

const exportContext = (data: ExportData) => [
  `Periode: ${data.periodLabel}`,
  `Kategori: ${data.categoryLabel}`,
  `Pencarian tabel: ${data.searchApplied ? "diterapkan" : "tidak diterapkan"}; urutan: ${data.sortText}`,
];

async function downloadExcel(data: ExportData) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Demonstrasi Agregat");
  const money = '"Rp"#,##0';
  const count = "#,##0";

  sheet.columns = [8, 44, 16, 24, 20, 22, 28, 20].map((width) => ({ width }));
  sheet.addRow([demoTitle]).font = { bold: true, size: 14 };
  sheet.addRow([demoNotice]).font = { italic: true };
  for (const line of exportContext(data)) sheet.addRow([line]);
  sheet.addRow([]);

  sheet.addRow(["Ringkasan periode dan kategori (tidak dipengaruhi pencarian)"]).font = {
    bold: true,
  };
  for (const item of data.summary) {
    const row = sheet.addRow([null, item.label, item.value, item.note]);
    row.getCell(3).numFmt = item.money ? money : count;
  }
  sheet.addRow([]);

  const head = sheet.addRow(tableHeadings);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.alignment = { wrapText: true, vertical: "middle" };
  head.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF006834" } };
  });

  data.rows.forEach((item, index) => {
    const row = sheet.addRow([
      index + 1,
      item.displayName,
      item.type,
      item.donorCount,
      item.transactionCount,
      item.totalContribution,
      item.category,
      item.lastPeriod,
    ]);
    row.getCell(4).numFmt = count;
    row.getCell(5).numFmt = count;
    row.getCell(6).numFmt = money;
  });
  if (data.rows.length === 0) sheet.addRow([null, "Tidak ada data agregat yang sesuai."]);
  sheet.addRow([]);
  sheet.addRow([overlapNotice]).font = { italic: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(data.periodId, "xlsx");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadPdf(data: ExportData) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = { left: 14, right: 14, bottom: 18 };

  pdf.setFontSize(15);
  pdf.text(demoTitle, 14, 16);
  pdf.setFontSize(9);
  pdf.text([demoNotice, ...exportContext(data)], 14, 23);

  autoTable(pdf, {
    startY: 42,
    head: [data.summary.map((item) => item.label)],
    body: [data.summary.map(formatValue), data.summary.map((item) => item.note)],
    theme: "grid",
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8 },
    margin,
  });

  autoTable(pdf, {
    head: [tableHeadings.map((heading) => heading.replace("—", "-"))],
    body: data.rows.length
      ? data.rows.map((item, index) => [
          index + 1,
          item.displayName,
          item.type,
          countFormatter.format(item.donorCount),
          countFormatter.format(item.transactionCount),
          formatRupiah(item.totalContribution),
          item.category,
          item.lastPeriod,
        ])
      : [[{ content: "Tidak ada data agregat yang sesuai.", colSpan: tableHeadings.length }]],
    headStyles: { fillColor: [0, 104, 52] },
    styles: { fontSize: 8, overflow: "linebreak" },
    columnStyles: {
      0: { cellWidth: 12 },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right", cellWidth: 36 },
    },
    margin,
  });

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.text(overlapNotice, 14, 197);
    pdf.text(`DEMONSTRASI - bukan dokumen resmi. Halaman ${page} dari ${pages}`, 14, 202);
  }

  pdf.save(fileName(data.periodId, "pdf"));
}

function Downloads({ data }: { data: ExportData }) {
  const [busy, setBusy] = useState<"Excel" | "PDF" | null>(null);
  const [error, setError] = useState("");

  async function run(format: "Excel" | "PDF") {
    setBusy(format);
    setError("");
    try {
      await (format === "Excel" ? downloadExcel(data) : downloadPdf(data));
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
          className={outlineButtonClass}
        >
          {busy === "PDF" ? "Menyiapkan PDF..." : "Unduh PDF (Demo)"}
        </button>
      </div>
      <p className="max-w-sm text-xs text-muted">
        Berisi data agregat demonstrasi sesuai periode, kategori, pencarian, dan urutan tabel (semua
        halaman).
      </p>
      <p role="alert" className="text-sm font-semibold text-ink">
        {error}
      </p>
    </div>
  );
}

type Bar = { id: string; label: string; value: number; active?: boolean };

function BarFigure({ title, description, bars }: { title: string; description: string; bars: Bar[] }) {
  const max = Math.max(1, ...bars.map((bar) => bar.value));

  return (
    <figure className={`${cardClass} min-w-0`}>
      <figcaption className="font-heading text-lg font-bold text-ink">{title}</figcaption>
      <p className="mt-2 text-sm text-muted">{description}</p>
      {bars.length === 0 ? (
        <p className="mt-6 text-sm text-muted">Belum ada data.</p>
      ) : (
        <ul className="mt-5 flex flex-col gap-2">
          {bars.map((bar) => (
            <li key={bar.id} className={`rounded-xl p-2 ${bar.active ? "bg-brand-soft" : ""}`}>
              <div className="flex flex-wrap justify-between gap-x-3 text-sm">
                <span className="text-muted">
                  {bar.label}
                  {bar.active && <span className="sr-only"> (terpilih)</span>}
                </span>
                <span className="font-semibold text-ink">{formatRupiah(bar.value)}</span>
              </div>
              <div aria-hidden="true" className="mt-1 h-2.5 rounded-full bg-line/60">
                <div
                  className="h-full rounded-full bg-brand"
                  style={{ width: `${(bar.value / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

export function DonorRecap({ dataset }: { dataset: DonorRecapDataset }) {
  const [periodId, setPeriodId] = useState("all");
  const [categoryId, setCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("totalContribution");
  const [direction, setDirection] = useState<SortDirection>("desc");
  const [page, setPage] = useState(1);

  const period = dataset.periods.find((item) => item.periodId === periodId) ?? dataset.periods[0];

  if (!period) {
    return <p className={`${cardClass} text-muted`}>Rekap donatur belum tersedia.</p>;
  }

  // Gabungan semua periode agar pilihan kategori tetap ada saat periode berganti.
  const categoryOptions = [
    ...new Map(
      dataset.periods.flatMap((item) =>
        item.categories.map((category) => [category.categoryId, category.categoryLabel] as const),
      ),
    ),
  ];
  const categoryLabel =
    categoryOptions.find(([id]) => id === categoryId)?.[1] ?? "Semua kategori";

  const years = dataset.periods.filter((item) => isYearId(item.periodId));
  const months = dataset.periods.filter((item) => isMonthId(item.periodId));
  const contextYear = period.periodId === "all" ? years[0]?.periodId : period.periodId.slice(0, 4);
  const annual = years.find((item) => item.periodId === contextYear);
  const archiveMonths = months.filter(
    (item) => period.periodId === "all" || item.periodId.startsWith(`${contextYear}-`),
  );

  const summary = summaryOf(period, categoryId);
  const trend = trendFor(dataset.monthlyTrend, period.periodId);
  const trendBars = trend.map((month) => ({
    id: month.periodId,
    label: formatChartMonth(month.periodId),
    value: month.categories
      .filter((item) => categoryId === "" || item.categoryId === categoryId)
      .reduce((sum, item) => sum + item.contribution, 0),
    active: month.periodId === period.periodId,
  }));
  const categoryBars = period.categories.map((item) => ({
    id: item.categoryId,
    label: item.categoryLabel,
    value: item.contribution,
    active: item.categoryId === categoryId,
  }));

  const needle = query.trim().toLocaleLowerCase("id-ID");
  const scopedRows = period.rows
    .filter((row) => categoryId === "" || row.categoryId === categoryId)
    .map(toTableRow);
  const rows = scopedRows
    .filter((row) =>
      [row.displayName, row.type, row.category, row.lastPeriod]
        .join(" ")
        .toLocaleLowerCase("id-ID")
        .includes(needle),
    )
    .sort((a, b) => compareRows(a, b, sortKey) * (direction === "asc" ? 1 : -1));
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  const exportData: ExportData = {
    periodId: period.periodId,
    periodLabel: period.label,
    categoryLabel,
    // Teks pencarian sengaja tidak diekspor karena diketik bebas oleh pengguna.
    searchApplied: needle !== "",
    sortText: `${columns.find((column) => column.key === sortKey)?.label.replace("—", "-")} (${
      direction === "asc" ? "naik" : "turun"
    })`,
    summary,
    rows,
  };

  function selectPeriod(id: string) {
    setPeriodId(id);
    setPage(1);
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <IllustrationNotice />

      <p role="note" className="rounded-xl border border-line bg-surface px-4 py-3 text-sm leading-6 text-ink">
        <strong>Privasi donatur.</strong> Nama hanya ditampilkan setelah persetujuan publikasi.
        Donatur anonim atau tanpa persetujuan ditampilkan sebagai Hamba Allah atau Donatur Anonim;
        nomor telepon, alamat, email, rekening, dan data pribadi lainnya tidak ditampilkan.
      </p>

      <div className={`${cardClass} flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between`}>
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
          <label className={fieldClass}>
            Periode
            <select
              value={period.periodId}
              onChange={(event) => selectPeriod(event.target.value)}
              className={controlClass}
            >
              {dataset.periods.map((item) => (
                <option key={item.periodId} value={item.periodId}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass}>
            Kategori
            <select
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
              className={controlClass}
            >
              <option value="">Semua kategori</option>
              {categoryOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Downloads key={`${period.periodId}-${categoryId}`} data={exportData} />
      </div>

      <p aria-live="polite" className="sr-only">
        Menampilkan rekap {period.label}, {categoryLabel}.
      </p>

      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {summary.map((item) => (
          <li key={item.label} className="rounded-2xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-muted">{item.label}</p>
            <p className="mt-3 break-words font-heading text-2xl font-extrabold text-brand-dark">
              {formatValue(item)}
            </p>
            <p className="mt-2 text-xs text-muted">{item.note} · Data ilustrasi</p>
          </li>
        ))}
      </ul>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <BarFigure
          title="Donasi Bulanan"
          description={`${
            isYearId(period.periodId)
              ? `Tahun ${period.periodId}`
              : `${trend.length} bulan hingga ${
                  isMonthId(period.periodId) ? period.label : "data terbaru"
                }`
          }, ${categoryLabel} (data ilustrasi).`}
          bars={trendBars}
        />
        <BarFigure
          title="Perbandingan Kontribusi per Kategori"
          description={`${period.label}, seluruh kategori (data ilustrasi).`}
          bars={categoryBars}
        />
      </div>

      <section aria-labelledby="donor-recap-archive" className={`${cardClass} min-w-0`}>
        <h2 id="donor-recap-archive" className="font-heading text-lg font-bold text-ink">
          Arsip Rekap
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className={fieldClass}>
            Rekap tahunan
            <select
              value={isYearId(period.periodId) ? period.periodId : ""}
              onChange={(event) => selectPeriod(event.target.value)}
              className={controlClass}
            >
              <option value="" disabled>
                Pilih tahun
              </option>
              {years.map((item) => (
                <option key={item.periodId} value={item.periodId}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass}>
            Arsip bulanan
            <select
              value={isMonthId(period.periodId) ? period.periodId : ""}
              onChange={(event) => selectPeriod(event.target.value)}
              className={controlClass}
            >
              <option value="" disabled>
                Pilih bulan
              </option>
              {archiveMonths.map((item) => (
                <option key={item.periodId} value={item.periodId}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {annual && (
          <>
            <h3 className="mt-5 text-sm font-bold text-ink">
              Ringkasan tahunan {annual.label} (seluruh kategori, data ilustrasi)
            </h3>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              {[
                { label: "Total Donatur", value: countFormatter.format(annual.totalDonors) },
                { label: "Total Kontribusi", value: formatRupiah(annual.totalContribution) },
                { label: "Jumlah Transaksi", value: countFormatter.format(annual.transactionCount) },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-line bg-surface p-4">
                  <dt className="text-sm text-muted">{item.label}</dt>
                  <dd className="mt-1 break-words font-bold text-ink">{item.value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </section>

      <section aria-labelledby="donor-recap-table" className={`${cardClass} min-w-0`}>
        <h2 id="donor-recap-table" className="font-heading text-xl font-bold text-ink">
          Daftar Donatur dan Rekap Kontribusi
        </h2>
        <p className="mt-2 text-sm text-muted">
          Nama individu hanya tampil jika persetujuan publikasi tersedia. Baris anonim dapat
          merangkum beberapa donatur dengan label yang sama. {overlapNotice}
        </p>
        <div className="mt-5 grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
          <label className={fieldClass}>
            Cari nama donatur
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Nama tampilan, jenis, kategori, atau periode"
              className={controlClass}
            />
          </label>
          <label className={fieldClass}>
            Urutkan menurut
            <select
              value={sortKey}
              onChange={(event) => {
                setSortKey(event.target.value as SortKey);
                setPage(1);
              }}
              className={controlClass}
            >
              {columns.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label}
                </option>
              ))}
            </select>
          </label>
          <label className={fieldClass}>
            Arah urutan
            <select
              value={direction}
              onChange={(event) => {
                setDirection(event.target.value as SortDirection);
                setPage(1);
              }}
              className={controlClass}
            >
              <option value="asc">Naik (A-Z, terkecil, terlama)</option>
              <option value="desc">Turun (Z-A, terbesar, terbaru)</option>
            </select>
          </label>
        </div>
        <p aria-live="polite" className="mt-4 text-sm text-muted">
          Menampilkan {pageRows.length ? `${start + 1}-${start + pageRows.length}` : 0} dari{" "}
          {rows.length} baris publik (total {scopedRows.length}). Halaman {currentPage} dari{" "}
          {pageCount}.
        </p>
        <div
          role="region"
          aria-label="Tabel data agregat, dapat digeser ke samping"
          tabIndex={0}
          className="mt-3 max-w-full overflow-x-auto rounded-xl border border-line focus-visible:outline-2 focus-visible:outline-brand"
        >
          <table className="w-full min-w-[1040px] text-left text-sm">
            <caption className="sr-only">
              Rekap nama publik dan label anonim {period.label}, {categoryLabel} (data ilustrasi)
            </caption>
            <thead className="bg-surface text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  No.
                </th>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={
                      column.key === sortKey
                        ? direction === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={`px-4 py-3 font-semibold ${column.numeric ? "text-right" : ""}`}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-ink">
              {pageRows.map((row, index) => (
                <tr key={start + index} className="align-top">
                  <td className="px-4 py-3">{start + index + 1}</td>
                  <td className="px-4 py-3">{row.displayName}</td>
                  <td className="px-4 py-3">{row.type}</td>
                  <td className="px-4 py-3 text-right">{countFormatter.format(row.donorCount)}</td>
                  <td className="px-4 py-3 text-right">
                    {countFormatter.format(row.transactionCount)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-brand">
                    {formatRupiah(row.totalContribution)}
                  </td>
                  <td className="px-4 py-3">{row.category}</td>
                  <td className="whitespace-nowrap px-4 py-3">{row.lastPeriod}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={tableHeadings.length} className="px-4 py-8 text-muted">
                    Tidak ada data agregat yang sesuai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <nav aria-label="Halaman tabel agregat" className="mt-4 flex justify-end gap-3">
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => setPage(currentPage - 1)}
            className={outlineButtonClass}
          >
            Sebelumnya
          </button>
          <button
            type="button"
            disabled={currentPage === pageCount}
            onClick={() => setPage(currentPage + 1)}
            className={outlineButtonClass}
          >
            Berikutnya
          </button>
        </nav>
      </section>
    </div>
  );
}
