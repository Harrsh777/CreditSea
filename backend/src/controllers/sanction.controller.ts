import { Request, Response } from "express";
import { Loan } from "../models/Loan.model";
import { BorrowerProfile } from "../models/BorrowerProfile.model";
import { DocumentModel } from "../models/Document.model";
import { AuditLog } from "../models/AuditLog.model";
import { createNotification } from "../services/notification.service";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import {
  buildPaginatedResult,
  getPagination,
} from "../utils/pagination";

function formatEmployment(type: string): string {
  return type.replace(/_/g, " ");
}

async function enrichAppliedLoan(loan: {
  borrowerId: { _id?: { toString(): string } };
  toObject: () => Record<string, unknown>;
}) {
  const borrowerRef = loan.borrowerId as { _id?: { toString(): string } };
  const borrowerId = borrowerRef._id?.toString();

  const [profile, salarySlip] = await Promise.all([
    borrowerId
      ? BorrowerProfile.findOne({ userId: borrowerId })
      : null,
    borrowerId
      ? DocumentModel.findOne({
          borrowerId,
          fileType: "SALARY_SLIP",
        }).sort({ createdAt: -1 })
      : null,
  ]);

  return {
    ...loan.toObject(),
    borrowerProfile: profile
      ? {
          pan: profile.pan,
          dob: profile.dob,
          monthlySalary: profile.monthlySalary,
          employmentType: profile.employmentType,
          employmentLabel: formatEmployment(profile.employmentType),
          creditScore: profile.creditScore ?? null,
          profileComplete: profile.profileComplete,
        }
      : null,
    salarySlip: salarySlip
      ? {
          url: salarySlip.fileUrl,
          fileName: salarySlip.storagePath?.split("/").pop() ?? "salary-slip",
          uploadedAt: salarySlip.createdAt,
        }
      : null,
    salarySlipUrl: salarySlip?.fileUrl ?? null,
  };
}

export const getAppliedLoans = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;
  const { skip, limit: take } = getPagination(page, limit);

  const filter = { status: "APPLIED" };

  const [loans, total] = await Promise.all([
    Loan.find(filter)
      .populate("borrowerId", "name email phone")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take),
    Loan.countDocuments(filter),
  ]);

  const enriched = await Promise.all(loans.map((loan) => enrichAppliedLoan(loan)));

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(enriched, total, page, take))
  );
};

export const approveLoan = async (
  req: Request,
  res: Response
): Promise<void> => {
  const loan = await Loan.findById(req.params.id);
  if (!loan) {
    throw new ApiError(404, "Loan not found");
  }

  if (loan.status !== "APPLIED") {
    throw new ApiError(400, "Only APPLIED loans can be sanctioned");
  }

  loan.status = "SANCTIONED";
  loan.sanctionedBy = req.user!._id;
  loan.rejectionReason = undefined;
  await loan.save();

  await AuditLog.create({
    actorId: req.user!._id,
    action: "LOAN_SANCTIONED",
    targetId: loan._id,
    targetModel: "Loan",
    metadata: { amount: loan.amount, borrowerId: loan.borrowerId },
  });

  await createNotification({
    userId: loan.borrowerId,
    type: "LOAN_APPROVED",
    title: "Loan approved",
    message: `Congratulations! Your loan of ₹${loan.amount.toLocaleString("en-IN")} has been sanctioned.`,
    loanId: loan._id,
  });

  res.status(200).json(
    new ApiResponse(200, loan, "Loan sanctioned successfully")
  );
};

export const rejectLoan = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { rejectionReason } = req.body;

  const loan = await Loan.findById(req.params.id);
  if (!loan) {
    throw new ApiError(404, "Loan not found");
  }

  if (loan.status !== "APPLIED") {
    throw new ApiError(400, "Only APPLIED loans can be rejected");
  }

  loan.status = "REJECTED";
  loan.rejectionReason = rejectionReason;
  await loan.save();

  await AuditLog.create({
    actorId: req.user!._id,
    action: "LOAN_REJECTED",
    targetId: loan._id,
    targetModel: "Loan",
    metadata: { rejectionReason, borrowerId: loan.borrowerId },
  });

  await createNotification({
    userId: loan.borrowerId,
    type: "LOAN_REJECTED",
    title: "Loan rejected",
    message: `Your loan application was not approved. Reason: ${rejectionReason}`,
    loanId: loan._id,
  });

  res.status(200).json(
    new ApiResponse(200, loan, "Loan rejected successfully")
  );
};
