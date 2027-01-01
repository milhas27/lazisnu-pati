import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { DisasterDonationDetail } from "@/components/laporan/DisasterDonationDetail";
import { getPublishedDisasterReports } from "@/lib/reports/disaster-donations";

export const instant = false;

export function generateStaticParams() {
  return getPublishedDisasterReports().map((report) => ({ periode: report.periodId }));
}

export async function generateMetadata({
  params,
}: PageProps<"/laporan/donasi-bencana/[periode]">): Promise<Metadata> {
  const { periode } = await params;
  const report = getPublishedDisasterReports().find((item) => item.periodId === periode);
  return {
    title: report
      ? `Detail Laporan Donasi Bencana ${report.label}`
      : "Laporan Donasi Bencana",
  };
}

export default async function DisasterDonationPeriodPage({
  params,
}: PageProps<"/laporan/donasi-bencana/[periode]">) {
  const { periode } = await params;
  const reports = getPublishedDisasterReports();
  const selected = reports.find((item) => item.periodId === periode);
  if (!selected) notFound();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Donasi Bencana", href: "/laporan/donasi-bencana" },
          { label: selected.label },
        ]}
        eyebrow="Laporan bulanan"
        title="Detail Laporan Donasi Bencana"
        description="Ringkasan donasi yang diterima dan penyaluran dana untuk program kemanusiaan berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          <DisasterDonationDetail reports={reports} selectedPeriodId={selected.periodId} />
        </div>
      </div>
    </>
  );
}
