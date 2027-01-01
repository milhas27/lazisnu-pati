// Semua data dan status di berkas ini adalah sintetis untuk demo, bukan data atau klaim resmi.
// Tidak ada penulisan ke database.

import { categoryAmounts, periodLabel, periods } from "./data";

export type CanSaleTransaction = {
  id: string;
  date: string;
  description: string;
  type: "collection" | "sale" | "expense";
  cansCollected: number;
  cansSold: number;
  salePrice: number | null;
  income: number;
  expense: number;
  balance: number;
};

export type CanActivityTotals = {
  cansCollected: number;
  cansSold: number;
  saleProceeds: number;
};

export type CanSalesReport = {
  periodId: string;
  label: string;
  status: "published" | "draft";
  openingBalance: number;
  income: number;
  expense: number;
  closingBalance: number;
  activity: CanActivityTotals;
  transactions: CanSaleTransaction[];
};

const DEMO_SALE_PRICE = 2_500;
const DEMO_UNSOLD_CANS = 300;

export function getPublishedCanSalesReports(): CanSalesReport[] {
  let carriedBalance = 0;

  const reports = periods.map((period): CanSalesReport => {
    const { income, expense } = categoryAmounts("jual-beli-kaleng", period);
    const openingBalance = carriedBalance;

    const totalSold = income / DEMO_SALE_PRICE;
    const firstSold = (totalSold * 60) / 100;
    const firstExpense = (expense * 60) / 100;

    const entry = (
      suffix: string,
      day: string,
      type: CanSaleTransaction["type"],
      description: string,
      values: { collected?: number; sold?: number; expense?: number },
    ): CanSaleTransaction => {
      const cansSold = values.sold ?? 0;
      const entryIncome = cansSold * DEMO_SALE_PRICE;
      const entryExpense = values.expense ?? 0;
      carriedBalance += entryIncome - entryExpense;

      return {
        id: `can-${period.id}-${suffix}`,
        date: `${period.id}-${day}`,
        description: `[Demo] ${description}`,
        type,
        cansCollected: values.collected ?? 0,
        cansSold,
        salePrice: type === "sale" ? DEMO_SALE_PRICE : null,
        income: entryIncome,
        expense: entryExpense,
        balance: carriedBalance,
      };
    };

    // Urutan pemanggilan harus kronologis karena saldo berjalan dihitung di sini.
    const transactions = [
      entry("collection", "03", "collection", "Pengumpulan kaleng", {
        collected: totalSold + DEMO_UNSOLD_CANS,
      }),
      entry("sale-1", "10", "sale", "Penjualan kaleng tahap 1", { sold: firstSold }),
      entry("expense-1", "12", "expense", "Biaya operasional tahap 1", { expense: firstExpense }),
      entry("sale-2", "22", "sale", "Penjualan kaleng tahap 2", { sold: totalSold - firstSold }),
      entry("expense-2", "25", "expense", "Biaya operasional tahap 2", {
        expense: expense - firstExpense,
      }),
    ];

    const activity = transactions.reduce<CanActivityTotals>(
      (totals, item) => ({
        cansCollected: totals.cansCollected + item.cansCollected,
        cansSold: totals.cansSold + item.cansSold,
        saleProceeds: totals.saleProceeds + item.income,
      }),
      { cansCollected: 0, cansSold: 0, saleProceeds: 0 },
    );

    return {
      periodId: period.id,
      label: periodLabel(period),
      status: "published",
      openingBalance,
      income,
      expense,
      closingBalance: carriedBalance,
      activity,
      transactions,
    };
  });

  return reports.filter((report) => report.status === "published").reverse();
}
