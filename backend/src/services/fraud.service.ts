import { BorrowerProfile } from "../models/BorrowerProfile.model";
import { Loan } from "../models/Loan.model";
import { LoginAttempt } from "../models/LoginAttempt.model";
import { User } from "../models/User.model";

export type FraudAlertType =
  | "DUPLICATE_PAN"
  | "HIGH_LOAN_AMOUNT"
  | "FAILED_LOGIN_ATTEMPTS";

export interface FraudAlert {
  id: string;
  type: FraudAlertType;
  severity: "high" | "medium" | "low";
  title: string;
  description: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

const HIGH_LOAN_THRESHOLD = 400_000;
const FAILED_LOGIN_THRESHOLD = 3;
const FAILED_LOGIN_WINDOW_MS = 24 * 60 * 60 * 1000;

export async function detectFraudAlerts(): Promise<FraudAlert[]> {
  const alerts: FraudAlert[] = [];

  const panGroups = await BorrowerProfile.aggregate([
    {
      $group: {
        _id: "$pan",
        count: { $sum: 1 },
        userIds: { $push: "$userId" },
      },
    },
    { $match: { count: { $gt: 1 } } },
  ]);

  for (const group of panGroups) {
    const users = await User.find({ _id: { $in: group.userIds } }).select(
      "name email"
    );
    alerts.push({
      id: `pan-${group._id}`,
      type: "DUPLICATE_PAN",
      severity: "high",
      title: "Same PAN on multiple accounts",
      description: `PAN ${String(group._id).slice(0, 5)}**** is linked to ${group.count} borrower accounts.`,
      metadata: {
        pan: group._id,
        accounts: users.map((u) => ({
          id: u._id,
          name: u.name,
          email: u.email,
        })),
      },
    });
  }

  const highLoans = await Loan.find({
    amount: { $gte: HIGH_LOAN_THRESHOLD },
    status: { $in: ["APPLIED", "SANCTIONED", "DISBURSED", "ACTIVE"] },
  })
    .populate("borrowerId", "name email")
    .limit(50);

  for (const loan of highLoans) {
    const borrower = loan.borrowerId as { _id?: { toString(): string }; name?: string };
    alerts.push({
      id: `high-loan-${loan._id}`,
      type: "HIGH_LOAN_AMOUNT",
      severity: "medium",
      title: "Unusually high loan request",
      description: `Loan of ₹${loan.amount.toLocaleString("en-IN")} requested by ${borrower?.name ?? "borrower"}.`,
      entityId: loan._id.toString(),
      metadata: { amount: loan.amount, status: loan.status },
    });
  }

  const since = new Date(Date.now() - FAILED_LOGIN_WINDOW_MS);
  const failedByEmail = await LoginAttempt.aggregate([
    { $match: { success: false, createdAt: { $gte: since } } },
    { $group: { _id: "$email", count: { $sum: 1 } } },
    { $match: { count: { $gte: FAILED_LOGIN_THRESHOLD } } },
  ]);

  for (const row of failedByEmail) {
    alerts.push({
      id: `login-${row._id}`,
      type: "FAILED_LOGIN_ATTEMPTS",
      severity: "medium",
      title: "Multiple failed login attempts",
      description: `${row.count} failed login attempts for ${row._id} in the last 24 hours.`,
      metadata: { email: row._id, count: row.count },
    });
  }

  return alerts;
}
