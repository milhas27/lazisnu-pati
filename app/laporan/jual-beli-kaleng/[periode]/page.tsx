import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { CanSalesDetail } from "@/components/laporan/CanSalesDetail";
import { getPublishedCanSalesReports } from "@/lib/reports/can-sales";

export const instant = false;

export function generateStaticParams() {
  return getPublishedCanSalesReports().map((report) => ({ periode: report.periodId }));
}

export async function generateMetadata({
  params,
}: PageProps<"/laporan/jual-beli-kaleng/[periode]">): Promise<Metadata> {
  const { periode } = await params;
  const report = getPublishedCanSalesReports().find((item) => item.periodId === periode);
  return {
    title: report ? `Detail Laporan Jual Beli Kaleng ${report.label}` : "Laporan Jual Beli Kaleng",
  };
}

export default async function CanSalesPeriodPage({
  params,
}: PageProps<"/laporan/jual-beli-kaleng/[periode]">) {
  const { periode } = await params;
  const reports = getPublishedCanSalesReports();
  const selected = reports.find((item) => item.periodId === periode);
  if (!selected) notFound();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Jual Beli Kaleng", href: "/laporan/jual-beli-kaleng" },
          { label: selected.label },
        ]}
        eyebrow="Laporan bulanan"
        title="Detail Laporan Jual Beli Kaleng"
        description="Ringkasan kaleng terkumpul, penjualan, dan penggunaan dana berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          <CanSalesDetail reports={reports} selectedPeriodId={selected.periodId} />
        </div>
      </div>
    </>
  );
}
