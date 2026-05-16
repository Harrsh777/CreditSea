import { Request, Response } from "express";
import { Loan } from "../models/Loan.model";
import { BankAccount } from "../models/BankAccount.model";
import { AuditLog } from "../models/AuditLog.model";
import { createNotification } from "../services/notification.service";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import {
  buildPaginatedResult,
  getPagination,
} from "../utils/pagination";

export const getSanctionedLoans = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const { skip, limit: take } = getPagination(page, limit);

  const filter = { status: "SANCTIONED" };

  const [loans, total] = await Promise.all([
    Loan.find(filter)
      .populate("borrowerId", "name email phone")
      .populate("sanctionedBy", "name email")
      .populate("bankAccountId")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take),
    Loan.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(loans, total, page, take))
  );
};

export const disburseLoan = async (
  req: Request,
  res: Response
): Promise<void> => {
  const loan = await Loan.findById(req.params.id);
  if (!loan) {
    throw new ApiError(404, "Loan not found");
  }

  if (loan.status !== "SANCTIONED") {
    throw new ApiError(400, "Only SANCTIONED loans can be disbursed");
  }

  const bankAccount =
    (await BankAccount.findOne({
      userId: loan.borrowerId,
      isDefault: true,
    })) ??
    (await BankAccount.findOne({ userId: loan.borrowerId }).sort({
      createdAt: -1,
    }));

  if (!bankAccount) {
    throw new ApiError(
      400,
      "Borrower has no bank account on file. Ask them to add one before disbursement."
    );
  }

  const disbursedAt = new Date();
  const dueDate = new Date(disbursedAt);
  dueDate.setDate(dueDate.getDate() + loan.tenureDays);

  loan.disbursedBy = req.user!._id;
  loan.bankAccountId = bankAccount._id;
  loan.disbursedAt = disbursedAt;
  loan.dueDate = dueDate;
  loan.status = "ACTIVE";
  await loan.save();

  const populated = await Loan.findById(loan._id)
    .populate("borrowerId", "name email phone")
    .populate("bankAccountId");

  await AuditLog.create({
    actorId: req.user!._id,
    action: "LOAN_DISBURSED",
    targetId: loan._id,
    targetModel: "Loan",
    metadata: {
      amount: loan.amount,
      borrowerId: loan.borrowerId,
      outstandingAmount: loan.outstandingAmount,
    },
  });

  await createNotification({
    userId: loan.borrowerId,
    type: "LOAN_DISBURSED",
    title: "Funds disbursed",
    message: `₹${loan.amount.toLocaleString("en-IN")} has been disbursed to your account. Repayment of ₹${loan.totalRepayment.toLocaleString("en-IN")} is due in ${loan.tenureDays} days.`,
    loanId: loan._id,
  });

  res.status(200).json(
    new ApiResponse(200, populated, "Loan disbursed and marked ACTIVE")
  );
};
