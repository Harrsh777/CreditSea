import { Request, Response } from "express";
import { Loan } from "../models/Loan.model";
import { ApiResponse } from "../utils/ApiResponse";
import { recordPayment } from "../services/payment.service";
import { applyPenaltiesForLoans } from "../services/penalty.service";
import {
  buildPaginatedResult,
  getPagination,
} from "../utils/pagination";

export const getActiveLoans = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const { skip, limit: take } = getPagination(page, limit);

  const priority = req.query.priority as string | undefined;
  const filter: Record<string, unknown> = { status: "ACTIVE" };
  if (priority) {
    filter.priorityTags = priority;
  }

  await applyPenaltiesForLoans();

  const [loans, total] = await Promise.all([
    Loan.find(filter)
      .populate("borrowerId", "name email phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take),
    Loan.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(loans, total, page, take))
  );
};

export const recordLoanPayment = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { loanId } = req.params;
  const { utr, amount } = req.body;

  const { loan, payment } = await recordPayment(
    loanId,
    utr,
    amount,
    req.user!._id
  );

  res.status(201).json(
    new ApiResponse(
      201,
      { loan, payment },
      "Payment recorded successfully"
    )
  );
};
