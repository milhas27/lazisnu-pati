// Seluruh data di berkas ini sintetis dan hanya untuk pratinjau (demo), bukan data keuangan
// resmi LAZISNU Pati. Ini mencakup nominal, tanggal, uraian, program, tujuan, status publikasi,
// dan status penyaluran. Tidak ada program yang merujuk pada kejadian bencana nyata.
// Sumber data asli kelak dapat menggantikan berkas ini selama mengembalikan tipe yang sama.

import { categoryAmounts, periodLabel, periods } from "./data";

export type DisasterTransaction = {
  id: string;
  date: string; // ISO YYYY-MM-DD
  description: string;
  program: string;
  income: number;
  expense: number;
  balance: number;
  disbursementStatus: string;
};

export type DisasterProgram = {
  id: string;
  name: string;
  purpose: string;
  disbursementStatus: string;
};

export type DisasterReport = {
  periodId: string;
  label: string;
  status: "published" | "draft";
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  programs: DisasterProgram[];
  transactions: DisasterTransaction[];
};

const logisticsProgram: DisasterProgram = {
  id: "demo-logistik-darurat",
  name: "[Demo] Program Contoh Logistik Darurat",
  purpose: "Ilustrasi tujuan: penyediaan paket kebutuhan pokok bagi penerima manfaat fiktif.",
  disbursementStatus: "[Demo] Tersalurkan sebagian",
};

const recoveryProgram: DisasterProgram = {
  id: "demo-pemulihan-hunian",
  name: "[Demo] Program Contoh Pemulihan Hunian",
  purpose: "Ilustrasi tujuan: bantuan perbaikan hunian bagi penerima manfaat fiktif.",
  disbursementStatus: "[Demo] Tersalurkan sebagian",
};

// Membagi total 60/40; bagian kedua berupa sisa agar jumlahnya selalu tepat.
function split(total: number): [number, number] {
  const first = Math.round(total * 0.6);
  return [first, total - first];
}

function buildReports(): DisasterReport[] {
  let carriedBalance = 0;

  return [...periods]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((period) => {
      const { income, expense } = categoryAmounts("donasi-bencana", period);
      const [firstIncome, secondIncome] = split(income);
      const [firstExpense, secondExpense] = split(expense);

      // Urutan entri harus kronologis karena saldo dihitung berjalan.
      const entries = [
        {
          day: 4,
          description: "[Demo] Penerimaan donasi bencana tahap pertama",
          program: logisticsProgram.name,
          income: firstIncome,
          expense: 0,
          disbursementStatus: "[Demo] Dana diterima",
        },
        {
          day: 11,
          description: "[Demo] Penyaluran paket logistik contoh",
          program: logisticsProgram.name,
          income: 0,
          expense: firstExpense,
          disbursementStatus: "[Demo] Tersalurkan",
        },
        {
          day: 18,
          description: "[Demo] Penerimaan donasi bencana tahap kedua",
          program: recoveryProgram.name,
          income: secondIncome,
          expense: 0,
          disbursementStatus: "[Demo] Dana diterima",
        },
        {
          day: 25,
          description: "[Demo] Penyaluran bantuan pemulihan hunian contoh",
          program: recoveryProgram.name,
          income: 0,
          expense: secondExpense,
          disbursementStatus: "[Demo] Tersalurkan",
        },
      ];

      const openingBalance = carriedBalance;
      const transactions = entries.map(({ day, ...entry }, index) => {
        carriedBalance += entry.income - entry.expense;
        return {
          id: `donasi-bencana-${period.id}-${index + 1}`,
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
        programs: [{ ...logisticsProgram }, { ...recoveryProgram }],
        transactions,
      };
    });
}

export function getPublishedDisasterReports(): DisasterReport[] {
  // Saldo dihitung dari periode terlama, lalu hasilnya diurutkan terbaru lebih dulu.
  return buildReports()
    .filter((report) => report.status === "published")
    .reverse();
}
