// DEMO SAJA: seluruh donatur dan transaksi di modul ini sintetis/ilustrasi.
// Proyek ini belum memiliki sumber data donatur nyata, skema basis data,
// migrasi, maupun kebijakan RLS. Jangan diperlakukan sebagai data resmi.
//
// Kunci donatur, status persetujuan, dan pilihan anonim hanya dipakai di server.
// Hasil yang diekspor hanya berisi agregat; nama demo muncul hanya bila donatur
// menyetujui publikasi dan tidak memilih anonim.
import "server-only";

import {
  categories,
  categoryAmounts,
  periodLabel,
  periods,
  type CategoryId,
  type Period,
} from "./data";

export type DonorCategoryId = Exclude<CategoryId, "rekap-donatur">;
export type DonorType = "individu" | "lembaga";

export type CategoryAggregate = {
  categoryId: DonorCategoryId;
  categoryLabel: string;
  donorCount: number;
  transactionCount: number;
  contribution: number;
};

// Baris publik per kategori: satu donatur demo yang menyetujui publikasi, atau
// gabungan donatur berlabel "Hamba Allah" / "Donatur Anonim" per jenis donatur.
export type DonorPublicRow = {
  displayName: string;
  donorType: DonorType;
  transactionCount: number;
  totalContribution: number;
  categoryId: DonorCategoryId;
  categoryLabel: string;
  donorCount: number;
  lastDonationPeriod: string;
};

export type DonorPeriodAggregate = {
  periodId: string;
  label: string;
  // Unik lintas kategori, sehingga bukan penjumlahan donorCount per kategori.
  totalDonors: number;
  individualDonors: number;
  organizationDonors: number;
  totalContribution: number;
  // Donatur yang kontribusi pertamanya (sepanjang data) jatuh di periode ini.
  newDonors: number;
  activeDonors: number;
  transactionCount: number;
  categories: CategoryAggregate[];
  rows: DonorPublicRow[];
};

export type DonorRecapDataset = {
  periods: DonorPeriodAggregate[];
  monthlyTrend: {
    periodId: string;
    label: string;
    year: number;
    categories: CategoryAggregate[];
  }[];
};

type DemoTransaction = {
  id: number;
  donorKey: number;
  donorType: DonorType;
  categoryId: DonorCategoryId;
  periodId: string;
  amount: number;
};

const donorCategories = categories.flatMap((category) =>
  category.id === "rekap-donatur"
    ? []
    : [{ id: category.id, label: category.name.replace(/^Laporan /, "") }],
);

const donorTypes: DonorType[] = ["individu", "lembaga"];

// 60 donatur sintetis: 36 aktif sejak bulan pertama, sisanya bergabung bertahap.
// Nama, persetujuan, dan pilihan anonim seluruhnya sintetis.
const demoDonors = Array.from({ length: 60 }, (_, key) => {
  const type: DonorType = key % 5 === 4 ? "lembaga" : "individu";
  const organizationsSoFar = Math.floor((key + 1) / 5);
  const sequence = type === "lembaga" ? organizationsSoFar : key + 1 - organizationsSoFar;
  return {
    key,
    type,
    joinIndex: key < 36 ? 0 : Math.min(key - 35, periods.length - 1),
    name: `${type === "lembaga" ? "Lembaga" : "Donatur"} Demo ${String(sequence).padStart(2, "0")}`,
    publicationConsent: key % 3 !== 0,
    anonymous: key % 7 === 3,
  };
});

function buildLedger() {
  const ledger: DemoTransaction[] = [];

  periods.forEach((period, monthIndex) => {
    donorCategories.forEach((category, categoryIndex) => {
      // Pola deterministik; donatur baru selalu berdonasi pada bulan bergabung.
      const givers = demoDonors.filter(
        (donor) =>
          donor.joinIndex <= monthIndex &&
          ((donor.joinIndex === monthIndex && donor.key % donorCategories.length === categoryIndex) ||
            (donor.key * 7 + monthIndex * 3 + categoryIndex * 5) % (categoryIndex + 3) === 0),
      );
      // Sebagian lembaga bertransaksi dua kali dalam sebulan.
      const entries = givers.flatMap((donor) =>
        donor.type === "lembaga" && (donor.key + monthIndex) % 2 === 0 ? [donor, donor] : [donor],
      );
      const weights = entries.map((donor) => (donor.type === "lembaga" ? 4 : 1 + (donor.key % 3)));
      const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
      const { income } = categoryAmounts(category.id, period);

      // Pembulatan kumulatif menjamin jumlahnya tepat sama dengan income.
      let cumulativeWeight = 0;
      let allocated = 0;
      entries.forEach((donor, index) => {
        cumulativeWeight += weights[index];
        const target = Math.round((income * cumulativeWeight) / totalWeight);
        ledger.push({
          id: ledger.length + 1,
          donorKey: donor.key,
          donorType: donor.type,
          categoryId: category.id,
          periodId: period.id,
          amount: target - allocated,
        });
        allocated = target;
      });
    });
  });

  return ledger;
}

const countDonors = (transactions: DemoTransaction[]) =>
  new Set(transactions.map((transaction) => transaction.donorKey)).size;

const sumAmounts = (transactions: DemoTransaction[]) =>
  transactions.reduce((sum, transaction) => sum + transaction.amount, 0);

function aggregateCategories(transactions: DemoTransaction[]): CategoryAggregate[] {
  return donorCategories.map(({ id, label }) => {
    const matching = transactions.filter((transaction) => transaction.categoryId === id);
    return {
      categoryId: id,
      categoryLabel: label,
      donorCount: countDonors(matching),
      transactionCount: matching.length,
      contribution: sumAmounts(matching),
    };
  });
}

// Pilihan anonim selalu didahulukan, sekalipun ada persetujuan publikasi.
// groupKey bersifat internal dan tidak boleh ikut dikembalikan.
function publicIdentity(donorKey: number) {
  const donor = demoDonors[donorKey];
  if (donor.anonymous) return { groupKey: "anonymous", displayName: "Hamba Allah" };
  if (!donor.publicationConsent) return { groupKey: "no-consent", displayName: "Donatur Anonim" };
  return { groupKey: `donor:${donor.key}`, displayName: donor.name };
}

function aggregateRows(transactions: DemoTransaction[]): DonorPublicRow[] {
  return donorTypes.flatMap((donorType) =>
    donorCategories.flatMap(({ id, label }) => {
      const matching = transactions.filter(
        (transaction) => transaction.donorType === donorType && transaction.categoryId === id,
      );
      const groups = new Map<string, { displayName: string; entries: DemoTransaction[] }>();
      for (const transaction of matching) {
        const { groupKey, displayName } = publicIdentity(transaction.donorKey);
        const group = groups.get(groupKey);
        if (group) group.entries.push(transaction);
        else groups.set(groupKey, { displayName, entries: [transaction] });
      }

      return [...groups.values()]
        .sort((a, b) => a.displayName.localeCompare(b.displayName, "id-ID"))
        .map(({ displayName, entries }) => ({
          displayName,
          donorType,
          categoryId: id,
          categoryLabel: label,
          donorCount: countDonors(entries),
          transactionCount: entries.length,
          totalContribution: sumAmounts(entries),
          // Buku besar tersusun kronologis.
          lastDonationPeriod: entries[entries.length - 1].periodId,
        }));
    }),
  );
}

export function getDonorRecapDataset(): DonorRecapDataset {
  const ledger = buildLedger();

  const firstPeriodByDonor = new Map<number, string>();
  for (const { donorKey, periodId } of ledger) {
    if (!firstPeriodByDonor.has(donorKey)) firstPeriodByDonor.set(donorKey, periodId);
  }
  const firstPeriods = [...firstPeriodByDonor.values()];

  function aggregatePeriod(
    periodId: string,
    label: string,
    includes: (id: string) => boolean,
  ): DonorPeriodAggregate {
    const transactions = ledger.filter((transaction) => includes(transaction.periodId));
    const totalDonors = countDonors(transactions);
    const countType = (type: DonorType) =>
      countDonors(transactions.filter((transaction) => transaction.donorType === type));

    return {
      periodId,
      label,
      totalDonors,
      individualDonors: countType("individu"),
      organizationDonors: countType("lembaga"),
      totalContribution: sumAmounts(transactions),
      newDonors: firstPeriods.filter(includes).length,
      activeDonors: totalDonors,
      transactionCount: transactions.length,
      categories: aggregateCategories(transactions),
      rows: aggregateRows(transactions),
    };
  }

  const newestMonths: Period[] = [...periods].reverse();
  const newestYears = [...new Set(newestMonths.map((period) => period.year))];

  return {
    // Urutan: semua, lalu tiap tahun terbaru diikuti bulan-bulannya.
    periods: [
      aggregatePeriod("all", "Semua periode", () => true),
      ...newestYears.flatMap((year) => [
        aggregatePeriod(String(year), `Tahun ${year}`, (id) => id.startsWith(`${year}-`)),
        ...newestMonths
          .filter((period) => period.year === year)
          .map((period) =>
            aggregatePeriod(period.id, periodLabel(period), (id) => id === period.id),
          ),
      ]),
    ],
    // Kronologis (lama ke baru) untuk grafik tren.
    monthlyTrend: periods.map((period) => ({
      periodId: period.id,
      label: periodLabel(period),
      year: period.year,
      categories: aggregateCategories(
        ledger.filter((transaction) => transaction.periodId === period.id),
      ),
    })),
  };
}
