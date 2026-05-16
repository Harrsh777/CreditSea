import mongoose, { Types } from "mongoose";
import { Loan } from "../models/Loan.model";
import { Payment } from "../models/Payment.model";
import { AuditLog } from "../models/AuditLog.model";
import { ApiError } from "../utils/ApiError";
import { createNotification } from "./notification.service";
import { applyPenaltiesIfOverdue } from "./penalty.service";

export async function recordPayment(
  loanId: string,
  utr: string,
  amount: number,
  collectedBy: Types.ObjectId
) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const loan = await Loan.findById(loanId).session(session);
    if (!loan) {
      throw new ApiError(404, "Loan not found");
    }

    if (!["ACTIVE", "DISBURSED"].includes(loan.status)) {
      throw new ApiError(
        400,
        "Payments can only be recorded for ACTIVE or DISBURSED loans"
      );
    }

    await applyPenaltiesIfOverdue(loan);

    const existingUtr = await Payment.findOne({ utr }).session(session);
    if (existingUtr) {
      throw new ApiError(409, "Duplicate UTR: payment already recorded");
    }

    if (amount <= 0) {
      throw new ApiError(400, "Payment amount must be greater than zero");
    }

    if (amount > loan.outstandingAmount) {
      throw new ApiError(
        400,
        `Payment amount cannot exceed outstanding amount of ₹${loan.outstandingAmount}`
      );
    }

    const payment = await Payment.create(
      [
        {
          loanId: loan._id,
          utr: utr.trim(),
          amount,
          collectedBy,
        },
      ],
      { session }
    );

    loan.paidAmount = Math.round((loan.paidAmount + amount) * 100) / 100;
    const effectiveTotal =
      loan.totalRepayment + (loan.penaltyAmount ?? 0);
    loan.outstandingAmount = Math.max(
      0,
      Math.round((effectiveTotal - loan.paidAmount) * 100) / 100
    );

    if (loan.outstandingAmount <= 0) {
      loan.outstandingAmount = 0;
      loan.status = "CLOSED";
    }

    await loan.save({ session });

    await AuditLog.create(
      [
        {
          actorId: collectedBy,
          action: "PAYMENT_RECORDED",
          targetId: loan._id,
          targetModel: "Loan",
          metadata: {
            paymentId: payment[0]._id,
            utr,
            amount,
            newOutstanding: loan.outstandingAmount,
            newStatus: loan.status,
          },
        },
      ],
      { session }
    );

    await session.commitTransaction();

    const notifType = loan.status === "CLOSED" ? "LOAN_CLOSED" : "PAYMENT_RECORDED";
    const notifTitle =
      loan.status === "CLOSED" ? "Loan closed" : "Payment recorded";
    const notifMessage =
      loan.status === "CLOSED"
        ? `Your loan is fully repaid. Thank you for your payment of ₹${amount.toLocaleString("en-IN")}.`
        : `Payment of ₹${amount.toLocaleString("en-IN")} received (UTR: ${utr}). Outstanding: ₹${loan.outstandingAmount.toLocaleString("en-IN")}.`;

    await createNotification({
      userId: loan.borrowerId,
      type: notifType,
      title: notifTitle,
      message: notifMessage,
      loanId: loan._id,
    });

    return { loan, payment: payment[0] };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
}
