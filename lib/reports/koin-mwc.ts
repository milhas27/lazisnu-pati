// Seluruh data di berkas ini adalah data ilustrasi (demo), bukan data keuangan resmi LAZISNU Pati.
// Status "published" juga sintetis: belum ada data publikasi yang sebenarnya.

import { categoryAmounts, periodLabel, periods } from "./data";

export type KoinMwcTransaction = {
  id: string;
  date: string; // ISO YYYY-MM-DD
  description: string;
  category: string;
  income: number;
  expense: number;
  balance: number;
};

export type KoinMwcReport = {
  periodId: string;
  label: string;
  status: "published" | "draft";
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  transactions: KoinMwcTransaction[];
};

// Membagi total 60/40; bagian kedua berupa sisa agar jumlahnya selalu tepat.
function split(total: number): [number, number] {
  const first = Math.round(total * 0.6);
  return [first, total - first];
}

function buildReports(): KoinMwcReport[] {
  let carriedBalance = 0;

  return [...periods]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((period) => {
      const { income, expense } = categoryAmounts("koin-mwc", period);
      const [firstIncome, secondIncome] = split(income);
      const [firstExpense, secondExpense] = split(expense);

      // Urutan entri harus kronologis karena saldo dihitung berjalan.
      const entries = [
        {
          day: 5,
          description: "[Demo] Setoran Koin NU MWC tahap pertama",
          category: "Perolehan Koin MWC",
          income: firstIncome,
          expense: 0,
        },
        {
          day: 12,
          description: "[Demo] Penyaluran program sosial dari Koin NU MWC",
          category: "Penyaluran Koin MWC",
          income: 0,
          expense: firstExpense,
        },
        {
          day: 19,
          description: "[Demo] Setoran Koin NU MWC tahap kedua",
          category: "Perolehan Koin MWC",
          income: secondIncome,
          expense: 0,
        },
        {
          day: 26,
          description: "[Demo] Biaya operasional pengelolaan Koin NU MWC",
          category: "Operasional Koin MWC",
          income: 0,
          expense: secondExpense,
        },
      ];

      const openingBalance = carriedBalance;
      const transactions = entries.map(({ day, ...entry }, index) => {
        carriedBalance += entry.income - entry.expense;
        return {
          id: `koin-mwc-${period.id}-${index + 1}`,
          date: `${period.id}-${String(day).padStart(2, "0")}`,
          ...entry,
          balance: carriedBalance,
        };
      });

      return {
        periodId: period.id,
        label: periodLabel(period),
        status: "published" as const,
        openingBalance,
        income,
        expense,
        closingBalance: carriedBalance,
        transactions,
      };
    });
}

export function getPublishedKoinMwcReports(): KoinMwcReport[] {
  // Saldo dihitung dari periode terlama, lalu hasilnya diurutkan terbaru lebih dulu.
  return buildReports()
    .filter((report) => report.status === "published")
    .reverse();
}
