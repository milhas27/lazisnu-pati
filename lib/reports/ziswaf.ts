// Khusus demo: seluruh transaksi, saldo, dan status di berkas ini adalah contoh
// ilustratif, bukan data keuangan resmi LAZISNU Pati.

import { categoryAmounts, periodLabel, periods, type Period } from "./data";

export type ZiswafTransaction = {
  id: string;
  date: string; // ISO 8601 (YYYY-MM-DD)
  description: string;
  category: string;
  income: number;
  expense: number;
  balance: number; // saldo setelah transaksi ini
};

export type ZiswafReport = {
  periodId: string;
  label: string;
  status: "published" | "draft";
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  transactions: ZiswafTransaction[];
};

// Urutan mengikuti tanggal. `flow` menentukan total bulanan yang dipecah, dan
// `part` menentukan bagian pertama (60%) atau sisanya, sehingga jumlahnya tepat.
const transactionTemplates = [
  {
    day: "05",
    flow: "income",
    part: "first",
    category: "Zakat",
    description: "Contoh penerimaan zakat",
  },
  {
    day: "12",
    flow: "expense",
    part: "first",
    category: "Penyaluran Zakat",
    description: "Contoh penyaluran zakat kepada mustahik",
  },
  {
    day: "19",
    flow: "income",
    part: "rest",
    category: "Infak dan Sedekah",
    description: "Contoh penerimaan infak dan sedekah",
  },
  {
    day: "26",
    flow: "expense",
    part: "rest",
    category: "Program Sosial",
    description: "Contoh penyaluran program sosial",
  },
] as const;

function buildReport(period: Period, openingBalance: number): ZiswafReport {
  const totals = categoryAmounts("ziswaf", period);
  let balance = openingBalance;

  const transactions = transactionTemplates.map((template, index) => {
    const total = totals[template.flow];
    const firstPart = Math.round(total * 0.6);
    const amount = template.part === "first" ? firstPart : total - firstPart;
    const income = template.flow === "income" ? amount : 0;
    const expense = template.flow === "expense" ? amount : 0;
    balance += income - expense;

    return {
      id: `ziswaf-${period.id}-${index + 1}`,
      date: `${period.id}-${template.day}`,
      description: template.description,
      category: template.category,
      income,
      expense,
      balance,
    };
  });

  return {
    periodId: period.id,
    label: periodLabel(period),
    // Status demo: semua periode contoh dianggap sudah terbit.
    status: "published",
    openingBalance,
    income: totals.income,
    expense: totals.expense,
    closingBalance: balance,
    transactions,
  };
}

// Laporan terbit, terbaru lebih dulu. Transaksi di dalamnya tetap kronologis.
export function getPublishedZiswafReports(): ZiswafReport[] {
  // Rantai saldo dimulai dari nol pada bulan tertua.
  let carriedBalance = 0;

  const chain = [...periods]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((period) => {
      const report = buildReport(period, carriedBalance);
      carriedBalance = report.closingBalance;
      return report;
    });

  return chain.filter((report) => report.status === "published").reverse();
}
