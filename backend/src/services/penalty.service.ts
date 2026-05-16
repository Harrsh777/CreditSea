import { ILoan, Loan } from "../models/Loan.model";

const DAILY_PENALTY_RATE = 0.001;
const MAX_PENALTY_RATIO = 0.1;

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function daysBetween(from: Date, to: Date): number {
  const ms = startOfDay(to).getTime() - startOfDay(from).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

export function getLoanDueDate(loan: ILoan): Date | null {
  if (!loan.dueDate) return null;
  return new Date(loan.dueDate);
}

export function isLoanOverdue(loan: ILoan): boolean {
  const due = getLoanDueDate(loan);
  if (!due || loan.outstandingAmount <= 0) return false;
  return startOfDay(new Date()) > startOfDay(due);
}

export function getDaysOverdue(loan: ILoan): number {
  const due = getLoanDueDate(loan);
  if (!due) return 0;
  return daysBetween(due, new Date());
}

export async function applyPenaltiesIfOverdue(loan: ILoan): Promise<boolean> {
  if (!["ACTIVE", "DISBURSED"].includes(loan.status)) return false;
  if (loan.outstandingAmount <= 0) return false;

  const due = getLoanDueDate(loan);
  if (!due || startOfDay(new Date()) <= startOfDay(due)) return false;

  const daysOverdue = getDaysOverdue(loan);
  if (daysOverdue <= 0) return false;

  const maxPenalty = Math.round(loan.totalRepayment * MAX_PENALTY_RATIO * 100) / 100;
  const baseOutstanding =
    loan.totalRepayment + (loan.penaltyAmount ?? 0) - loan.paidAmount;
  const dailyPenalty =
    Math.round(baseOutstanding * DAILY_PENALTY_RATE * 100) / 100;

  const lastCalc = loan.lastPenaltyCalculatedAt
    ? startOfDay(loan.lastPenaltyCalculatedAt)
    : startOfDay(due);
  const daysSinceLastCalc = daysBetween(lastCalc, new Date());
  if (daysSinceLastCalc <= 0) return false;

  const incrementalPenalty = Math.round(
    dailyPenalty * daysSinceLastCalc * 100
  ) / 100;
  if (incrementalPenalty <= 0) return false;

  const newPenalty = Math.min(
    Math.round(((loan.penaltyAmount ?? 0) + incrementalPenalty) * 100) / 100,
    maxPenalty
  );

  if (newPenalty <= (loan.penaltyAmount ?? 0)) return false;

  loan.penaltyAmount = newPenalty;
  loan.outstandingAmount = Math.max(
    0,
    Math.round(
      (loan.totalRepayment + loan.penaltyAmount - loan.paidAmount) * 100
    ) / 100
  );
  loan.lastPenaltyCalculatedAt = new Date();
  await loan.save();
  return true;
}

export async function applyPenaltiesForLoans(loanIds?: string[]): Promise<void> {
  const filter: Record<string, unknown> = {
    status: { $in: ["ACTIVE", "DISBURSED"] },
    outstandingAmount: { $gt: 0 },
    dueDate: { $exists: true },
  };
  if (loanIds?.length) {
    filter._id = { $in: loanIds };
  }

  const loans = await Loan.find(filter);
  for (const loan of loans) {
    await applyPenaltiesIfOverdue(loan);
  }
}

export function getPenaltyBreakdown(loan: ILoan) {
  const daysOverdue = getDaysOverdue(loan);
  return {
    penaltyAmount: loan.penaltyAmount ?? 0,
    daysOverdue,
    isOverdue: isLoanOverdue(loan),
    dueDate: loan.dueDate?.toISOString() ?? null,
    principalRepayment: loan.totalRepayment,
    effectiveTotal: loan.totalRepayment + (loan.penaltyAmount ?? 0),
    paidAmount: loan.paidAmount,
    outstandingAmount: loan.outstandingAmount,
  };
}
