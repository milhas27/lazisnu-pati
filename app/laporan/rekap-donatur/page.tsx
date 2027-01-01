import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { DonorRecap } from "@/components/laporan/DonorRecap";
import { getDonorRecapDataset } from "@/lib/reports/donor-recap";

export const metadata: Metadata = {
  title: "Rekapitulasi Donatur",
  description: "Statistik agregat donatur dan kontribusi berdasarkan periode dan kategori.",
};

export default function DonorRecapPage() {
  const dataset = getDonorRecapDataset();

  return (
    <>
      <PageHeader
        breadcrumb={[
          { label: "Beranda", href: "/" },
          { label: "Laporan Keuangan", href: "/laporan" },
          { label: "Rekapitulasi Donatur" },
        ]}
        eyebrow="Rekap donatur"
        title="Rekapitulasi Donatur"
        description="Statistik kontribusi secara agregat menurut periode dan kategori, tanpa menampilkan identitas donatur."
      />
      <div className="bg-surface">
        <div className="mx-auto w-full max-w-[1280px] px-5 py-10 md:px-8 md:py-14">
          <DonorRecap dataset={dataset} />
        </div>
      </div>
    </>
  );
}
