import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DownloadArea, IllustrationNotice } from "@/components/laporan/shared";
import { ZiswafDetail } from "@/components/laporan/ZiswafDetail";
import { getPublishedZiswafReports } from "@/lib/reports/ziswaf";
import { PageHeader } from "@/components/layout/PageHeader";
import { ArrowLeftIcon } from "@/components/ui/icons";
import {
  categoryAmounts,
  donorCount,
  formatRupiah,
  periodLabel,
  reports,
} from "@/lib/reports/data";

type Props = PageProps<"/laporan/[kategori]/[periode]">;

export function generateStaticParams() {
  return reports.map((report) => ({ kategori: report.category.id, periode: report.period.id }));
}

async function findReport(params: Props["params"]) {
  const { kategori, periode } = await params;
  return reports.find((report) => report.category.id === kategori && report.period.id === periode);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const report = await findReport(params);
  return { title: report && `${report.category.name} ${periodLabel(report.period)}` };
}

export default async function LaporanBulananPage({ params }: Props) {
  const { kategori, periode } = await params;
  if (kategori === "ziswaf") {
    const reports = getPublishedZiswafReports();
    const selected = reports.find((item) => item.periodId === periode);
    if (!selected) notFound();

    return (
      <>
        <PageHeader
          breadcrumb={[
            { label: "Beranda", href: "/" },
            { label: "Laporan Keuangan", href: "/laporan" },
            { label: "Detail ZISWAF", href: "/laporan/ziswaf" },
            { label: selected.label },
          ]}
          eyebrow="Laporan bulanan"
          title="Detail Laporan ZISWAF"
          description="Ringkasan penghimpunan dan penyaluran zakat, infak, sedekah, dan wakaf berdasarkan periode laporan."
        />
        <div className="bg-surface">
          <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
            <ZiswafDetail reports={reports} selectedPeriodId={selected.periodId} />
          </div>
        </div>
      </>
    );
  }

  const report = await findReport(params);
  if (!report) notFound();

  const { category, period } = report;
  const { income, expense } = categoryAmounts(category.id, period);
  const figures = category.flow
    ? [
        { label: "Pemasukan", value: formatRupiah(income) },
        { label: "Pengeluaran", value: formatRupiah(expense) },
        { label: "Selisih periode ini", value: formatRupiah(income - expense) },
      ]
    : [{ label: "Jumlah donatur", value: donorCount(period).toLocaleString("id-ID") }];

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: category.name, href: `/laporan/${category.id}` },
          { label: periodLabel(period) },
        ]}
        eyebrow="Laporan bulanan"
        title={`${category.name} ${periodLabel(period)}`}
        description={`Dipublikasikan ${report.publishedAt} (ilustrasi).`}
      />
      <div className="bg-surface">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-5 py-10 md:px-8 md:py-14">
          <IllustrationNotice />
          <dl className="grid gap-4 md:grid-cols-3">
            {figures.map((figure) => (
              <div key={figure.label} className="rounded-2xl border border-line bg-white p-6 shadow-sm">
                <dt className="text-sm font-semibold text-muted">{figure.label}</dt>
                <dd className="mt-3 break-words font-heading text-2xl font-extrabold text-brand-dark">
                  {figure.value}
                </dd>
                <dd className="mt-2 text-xs text-muted">Data ilustrasi</dd>
              </div>
            ))}
          </dl>
          <DownloadArea periodText={periodLabel(period)} />
          <Link
            href={`/laporan/${category.id}`}
            className="inline-flex items-center gap-2 self-start text-sm font-semibold text-brand hover:text-brand-dark"
          >
            <ArrowLeftIcon className="size-4" />
            Kembali ke {category.name}
          </Link>
        </div>
      </div>
    </>
  );
}
