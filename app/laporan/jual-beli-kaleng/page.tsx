import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { CanSalesDetail } from "@/components/laporan/CanSalesDetail";
import { getPublishedCanSalesReports } from "@/lib/reports/can-sales";

export const metadata: Metadata = {
  title: "Detail Laporan Jual Beli Kaleng",
  description: "Ringkasan pengumpulan, penjualan kaleng, dan arus kas per periode.",
};

export default function CanSalesPage() {
  const reports = getPublishedCanSalesReports();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Jual Beli Kaleng" },
        ]}
        eyebrow="Laporan keuangan"
        title="Detail Laporan Jual Beli Kaleng"
        description="Ringkasan kaleng terkumpul, penjualan, dan penggunaan dana berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          {reports.length > 0 ? (
            <CanSalesDetail reports={reports} selectedPeriodId={reports[0].periodId} />
          ) : (
            <p className="text-muted">Belum ada laporan yang dipublikasikan.</p>
          )}
        </div>
      </div>
    </>
  );
}
