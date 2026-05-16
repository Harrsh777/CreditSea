import mongoose, { Document, Schema, Types } from "mongoose";

export const LOAN_STATUSES = [
  "DRAFT",
  "APPLIED",
  "SANCTIONED",
  "REJECTED",
  "DISBURSED",
  "ACTIVE",
  "CLOSED",
] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const PRIORITY_TAGS = ["HIGH_PRIORITY", "RISKY", "VIP"] as const;
export type PriorityTag = (typeof PRIORITY_TAGS)[number];

export interface ILoan extends Document {
  borrowerId: Types.ObjectId;
  amount: number;
  tenureDays: number;
  interestRate: number;
  interestAmount: number;
  totalRepayment: number;
  paidAmount: number;
  penaltyAmount: number;
  outstandingAmount: number;
  status: LoanStatus;
  priorityTags: PriorityTag[];
  rejectionReason?: string;
  sanctionedBy?: Types.ObjectId;
  disbursedBy?: Types.ObjectId;
  bankAccountId?: Types.ObjectId;
  dueDate?: Date;
  disbursedAt?: Date;
  lastPenaltyCalculatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const loanSchema = new Schema<ILoan>(
  {
    borrowerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    amount: { type: Number, required: true, min: 50000, max: 500000 },
    tenureDays: { type: Number, required: true, min: 30, max: 365 },
    interestRate: { type: Number, default: 12 },
    interestAmount: { type: Number, required: true },
    totalRepayment: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    penaltyAmount: { type: Number, default: 0 },
    outstandingAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: LOAN_STATUSES,
      default: "APPLIED",
    },
    priorityTags: {
      type: [{ type: String, enum: PRIORITY_TAGS }],
      default: [],
    },
    rejectionReason: { type: String },
    sanctionedBy: { type: Schema.Types.ObjectId, ref: "User" },
    disbursedBy: { type: Schema.Types.ObjectId, ref: "User" },
    bankAccountId: { type: Schema.Types.ObjectId, ref: "BankAccount" },
    dueDate: { type: Date },
    disbursedAt: { type: Date },
    lastPenaltyCalculatedAt: { type: Date },
  },
  { timestamps: true }
);

loanSchema.index({ borrowerId: 1 });
loanSchema.index({ status: 1 });
loanSchema.index({ priorityTags: 1 });

export const Loan = mongoose.model<ILoan>("Loan", loanSchema);
