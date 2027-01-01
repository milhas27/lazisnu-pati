import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { KoinMwcDetail } from "@/components/laporan/KoinMwcDetail";
import { getPublishedKoinMwcReports } from "@/lib/reports/koin-mwc";

export const metadata: Metadata = {
  title: "Detail Laporan Koin MWC",
  description: "Ringkasan penerimaan dan penggunaan Koin MWC per periode.",
};

export default function KoinMwcPage() {
  const reports = getPublishedKoinMwcReports();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Detail Koin MWC" },
        ]}
        eyebrow="Laporan keuangan"
        title="Detail Laporan Koin MWC"
        description="Ringkasan penerimaan dan penggunaan Koin NU dari tingkat MWC berdasarkan periode laporan."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          {reports.length > 0 ? (
            <KoinMwcDetail reports={reports} selectedPeriodId={reports[0].periodId} />
          ) : (
            <p className="text-muted">Belum ada laporan yang dipublikasikan.</p>
          )}
        </div>
      </div>
    </>
  );
}
