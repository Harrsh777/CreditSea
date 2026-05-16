import { Request, Response } from "express";
import { Loan } from "../models/Loan.model";
import { Payment } from "../models/Payment.model";
import { Notification } from "../models/Notification.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { createNotification } from "../services/notification.service";
import {
  applyPenaltiesIfOverdue,
  getPenaltyBreakdown,
} from "../services/penalty.service";

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isBeforeDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() < startOfDay(b).getTime();
}

export const getNotifications = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;

  const activeLoans = await Loan.find({
    borrowerId: userId,
    status: { $in: ["ACTIVE", "DISBURSED"] },
    outstandingAmount: { $gt: 0 },
  });

  const today = startOfDay(new Date());
  for (const loan of activeLoans) {
    const dueDate = startOfDay(addDays(loan.updatedAt, loan.tenureDays));
    if (isBeforeDay(dueDate, today)) {
      const existing = await Notification.findOne({
        userId,
        loanId: loan._id,
        type: "PAYMENT_OVERDUE",
        createdAt: { $gte: addDays(today, -7) },
      });
      if (!existing) {
        await createNotification({
          userId,
          type: "PAYMENT_OVERDUE",
          title: "Payment overdue",
          message: `Your loan of ₹${loan.amount.toLocaleString("en-IN")} has an overdue balance of ₹${loan.outstandingAmount.toLocaleString("en-IN")}.`,
          loanId: loan._id,
        });
      }
    }
  }

  const notifications = await Notification.find({ userId })
    .sort({ createdAt: -1 })
    .limit(50);

  const unreadCount = await Notification.countDocuments({
    userId,
    read: false,
  });

  res.status(200).json(
    new ApiResponse(200, { notifications, unreadCount })
  );
};

export const markNotificationsRead = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const { ids } = req.body as { ids?: string[] };

  const filter: Record<string, unknown> = { userId, read: false };
  if (ids?.length) {
    filter._id = { $in: ids };
  }

  await Notification.updateMany(filter, { read: true });

  const unreadCount = await Notification.countDocuments({
    userId,
    read: false,
  });

  res.status(200).json(
    new ApiResponse(200, { unreadCount }, "Notifications marked as read")
  );
};

export const getRepaymentCalendar = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;

  const loans = await Loan.find({
    borrowerId: userId,
    status: { $in: ["SANCTIONED", "DISBURSED", "ACTIVE", "CLOSED"] },
  }).sort({ createdAt: -1 });

  const loanIds = loans.map((l) => l._id);
  const payments = await Payment.find({ loanId: { $in: loanIds } }).sort({
    paidAt: -1,
  });

  const events: {
    id: string;
    loanId: string;
    type: "due" | "paid" | "pending";
    date: string;
    amount: number;
    label: string;
    utr?: string;
  }[] = [];

  for (const loan of loans) {
    const disbursedAt =
      loan.status !== "SANCTIONED"
        ? loan.updatedAt
        : addDays(loan.createdAt, 1);
    const dueDate = addDays(disbursedAt, loan.tenureDays);

    if (["ACTIVE", "DISBURSED"].includes(loan.status) && loan.outstandingAmount > 0) {
      const isOverdue = isBeforeDay(dueDate, new Date());
      events.push({
        id: `due-${loan._id}`,
        loanId: loan._id.toString(),
        type: isOverdue ? "pending" : "due",
        date: dueDate.toISOString(),
        amount: loan.outstandingAmount,
        label: isOverdue ? "Overdue payment" : "Repayment due",
      });
    }

    const loanPayments = payments.filter(
      (p) => p.loanId.toString() === loan._id.toString()
    );
    for (const p of loanPayments) {
      events.push({
        id: `paid-${p._id}`,
        loanId: loan._id.toString(),
        type: "paid",
        date: p.paidAt.toISOString(),
        amount: p.amount,
        label: "Payment received",
        utr: p.utr,
      });
    }
  }

  events.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  res.status(200).json(new ApiResponse(200, events));
};

export const getLoanDetail = async (
  req: Request,
  res: Response
): Promise<void> => {
  const loan = await Loan.findOne({
    _id: req.params.id,
    borrowerId: req.user!._id,
  });

  if (!loan) {
    throw new ApiError(404, "Loan not found");
  }

  await applyPenaltiesIfOverdue(loan);
  const refreshed = await Loan.findById(loan._id).populate("bankAccountId");

  const payments = await Payment.find({ loanId: loan._id }).sort({
    paidAt: -1,
  });

  const timeline = buildLoanTimeline(refreshed ?? loan, payments);
  const penaltyBreakdown = getPenaltyBreakdown(refreshed ?? loan);

  res.status(200).json(
    new ApiResponse(200, {
      loan: refreshed ?? loan,
      payments,
      timeline,
      penaltyBreakdown,
    })
  );
};

function buildLoanTimeline(
  loan: {
    status: string;
    createdAt: Date;
    updatedAt: Date;
    rejectionReason?: string;
    paidAmount: number;
  },
  payments: { paidAt: Date; amount: number }[]
) {
  const steps: {
    key: string;
    label: string;
    status: "completed" | "current" | "upcoming" | "rejected";
    date?: string;
    detail?: string;
  }[] = [
    { key: "applied", label: "Applied", status: "completed", date: loan.createdAt.toISOString() },
    {
      key: "review",
      label: "Under Review",
      status: loan.status === "APPLIED" ? "current" : "completed",
    },
    {
      key: "sanctioned",
      label: "Sanctioned",
      status:
        loan.status === "REJECTED"
          ? "rejected"
          : ["SANCTIONED", "DISBURSED", "ACTIVE", "CLOSED"].includes(loan.status)
            ? "completed"
            : "upcoming",
    },
    {
      key: "disbursed",
      label: "Disbursed",
      status: ["DISBURSED", "ACTIVE", "CLOSED"].includes(loan.status)
        ? "completed"
        : loan.status === "SANCTIONED"
          ? "current"
          : "upcoming",
    },
    {
      key: "payments",
      label: "Payments Made",
      status:
        payments.length > 0
          ? loan.status === "CLOSED"
            ? "completed"
            : "current"
          : ["ACTIVE", "DISBURSED"].includes(loan.status)
            ? "current"
            : "upcoming",
      detail:
        payments.length > 0
          ? `${payments.length} payment(s) · ₹${loan.paidAmount.toLocaleString("en-IN")}`
          : undefined,
    },
    {
      key: "closed",
      label: "Closed",
      status: loan.status === "CLOSED" ? "completed" : "upcoming",
    },
  ];

  if (loan.status === "REJECTED") {
    steps[2].status = "rejected";
    steps[2].detail = loan.rejectionReason;
  }

  return steps;
}
