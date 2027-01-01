import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { KoinMwcDetail } from "@/components/laporan/KoinMwcDetail";
import { getPublishedKoinMwcReports } from "@/lib/reports/koin-mwc";

export const instant = false;

export function generateStaticParams() {
  return getPublishedKoinMwcReports().map((report) => ({ periode: report.periodId }));
}

export async function generateMetadata({
  params,
}: PageProps<"/laporan/koin-mwc/[periode]">): Promise<Metadata> {
  const { periode } = await params;
  const report = getPublishedKoinMwcReports().find((item) => item.periodId === periode);
  return {
    title: report ? `Detail Laporan Koin MWC ${report.label}` : "Laporan Koin MWC",
  };
}

export default async function KoinMwcPeriodPage({
  params,
}: PageProps<"/laporan/koin-mwc/[periode]">) {
  const { periode } = await params;
  const reports = getPublishedKoinMwcReports();
  const selected = reports.find((item) => item.periodId === periode);
  if (!selected) notFound();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Detail Koin MWC", href: "/laporan/koin-mwc" },
          { label: selected.label },
        ]}
        eyebrow="Laporan bulanan"
        title="Detail Laporan Koin MWC"
        description="Ringkasan penerimaan dan penggunaan Koin NU dari tingkat MWC berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          <KoinMwcDetail reports={reports} selectedPeriodId={selected.periodId} />
        </div>
      </div>
    </>
  );
}
