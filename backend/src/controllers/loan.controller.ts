import { Request, Response } from "express";
import { Loan } from "../models/Loan.model";
import { User } from "../models/User.model";
import { BorrowerProfile } from "../models/BorrowerProfile.model";
import { BankAccount } from "../models/BankAccount.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { calculateLoan } from "../services/loan.service";
import { createNotification } from "../services/notification.service";
import { AuditLog } from "../models/AuditLog.model";
import {
  buildPaginatedResult,
  getPagination,
} from "../utils/pagination";

export const applyLoan = async (req: Request, res: Response): Promise<void> => {
  const borrowerId = req.user!._id;
  const { amount, tenureDays, bankAccountId } = req.body;

  const profile = await BorrowerProfile.findOne({ userId: borrowerId });
  if (!profile?.profileComplete) {
    throw new ApiError(
      400,
      "Complete your borrower profile before applying for a loan"
    );
  }

  const { interestAmount, totalRepayment, outstandingAmount } = calculateLoan(
    amount,
    tenureDays
  );

  let linkedBankAccountId;
  if (bankAccountId) {
    const account = await BankAccount.findOne({
      _id: bankAccountId,
      userId: borrowerId,
    });
    if (!account) {
      throw new ApiError(404, "Bank account not found");
    }
    linkedBankAccountId = account._id;
  } else {
    const defaultAccount = await BankAccount.findOne({
      userId: borrowerId,
      isDefault: true,
    });
    linkedBankAccountId = defaultAccount?._id;
  }

  const loan = await Loan.create({
    borrowerId,
    amount,
    tenureDays,
    interestRate: 12,
    interestAmount,
    totalRepayment,
    paidAmount: 0,
    penaltyAmount: 0,
    outstandingAmount,
    status: "APPLIED",
    bankAccountId: linkedBankAccountId,
  });

  await createNotification({
    userId: borrowerId,
    type: "LOAN_APPLIED",
    title: "Application submitted",
    message: `Your loan application for ₹${amount.toLocaleString("en-IN")} is under review.`,
    loanId: loan._id,
  });

  await AuditLog.create({
    actorId: borrowerId,
    action: "LOAN_APPLIED",
    targetId: loan._id,
    targetModel: "Loan",
    metadata: { amount, tenureDays },
  });

  res.status(201).json(
    new ApiResponse(201, loan, "Loan application submitted successfully")
  );
};

export const getMyLoans = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const { skip, limit: take } = getPagination(page, limit);

  const filter = { borrowerId: req.user!._id };

  const [loans, total] = await Promise.all([
    Loan.find(filter).sort({ createdAt: -1 }).skip(skip).limit(take),
    Loan.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(loans, total, page, take))
  );
};

export const getSalesLeads = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const search = (req.query.search as string)?.trim();
  const { skip, limit: take } = getPagination(page, limit);

  const userFilter: Record<string, unknown> = { role: "BORROWER" };
  if (search) {
    userFilter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }

  const [borrowers, total] = await Promise.all([
    User.find(userFilter)
      .select("name email phone createdAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take),
    User.countDocuments(userFilter),
  ]);

  const borrowerIds = borrowers.map((b) => b._id);
  const [profiles, loans] = await Promise.all([
    BorrowerProfile.find({ userId: { $in: borrowerIds } }),
    Loan.find({ borrowerId: { $in: borrowerIds } }).sort({ createdAt: -1 }),
  ]);

  const leads = borrowers.map((b) => {
    const profile = profiles.find(
      (p) => p.userId.toString() === b._id.toString()
    );
    const latestLoan = loans.find(
      (l) => l.borrowerId.toString() === b._id.toString()
    );

    const hasApplied = !!latestLoan && latestLoan.status !== "DRAFT";

    return {
      _id: b._id,
      name: b.name,
      email: b.email,
      phone: b.phone,
      createdAt: b.createdAt,
      profileStatus: profile?.profileComplete ? "complete" : "incomplete",
      loanStatus: latestLoan?.status ?? "Not Applied",
      hasApplied,
      applicationStatus: hasApplied ? "Applied" : "Not Applied",
    };
  });

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(leads, total, page, take))
  );
};

export const getAllLoansAdmin = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const status = req.query.status as string | undefined;
  const priority = req.query.priority as string | undefined;
  const { skip, limit: take } = getPagination(page, limit);

  const filter: Record<string, unknown> = {};
  if (status) {
    filter.status = status;
  }
  if (priority) {
    filter.priorityTags = priority;
  }

  const [loans, total] = await Promise.all([
    Loan.find(filter)
      .populate("borrowerId", "name email phone")
      .populate("sanctionedBy", "name email")
      .populate("disbursedBy", "name email")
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

export const getAllUsersAdmin = async (
  _req: Request,
  res: Response
): Promise<void> => {
  const users = await User.find().select("-password").sort({ createdAt: -1 });

  res.status(200).json(new ApiResponse(200, users));
};
