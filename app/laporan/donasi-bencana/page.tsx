import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { DisasterDonationDetail } from "@/components/laporan/DisasterDonationDetail";
import { getPublishedDisasterReports } from "@/lib/reports/disaster-donations";

export const metadata: Metadata = {
  title: "Detail Laporan Donasi Bencana",
  description: "Ringkasan donasi masuk dan penyaluran dana bencana per periode.",
};

export default function DisasterDonationPage() {
  const reports = getPublishedDisasterReports();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Donasi Bencana" },
        ]}
        eyebrow="Laporan keuangan"
        title="Detail Laporan Donasi Bencana"
        description="Ringkasan donasi yang diterima dan penyaluran dana untuk program kemanusiaan berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          {reports.length > 0 ? (
            <DisasterDonationDetail reports={reports} selectedPeriodId={reports[0].periodId} />
          ) : (
            <p className="text-muted">Belum ada laporan yang dipublikasikan.</p>
          )}
        </div>
      </div>
    </>
  );
}
