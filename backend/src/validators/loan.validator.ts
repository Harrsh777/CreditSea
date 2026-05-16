import { z } from "zod";

export const applyLoanSchema = z.object({
  amount: z.coerce
    .number()
    .min(50000, "Minimum loan amount is ₹50,000")
    .max(500000, "Maximum loan amount is ₹5,00,000"),
  tenureDays: z.coerce
    .number()
    .int("Tenure must be a whole number of days")
    .min(30, "Minimum tenure is 30 days")
    .max(365, "Maximum tenure is 365 days"),
  bankAccountId: z.string().optional(),
});

export const rejectLoanSchema = z.object({
  rejectionReason: z
    .string()
    .min(5, "Rejection reason must be at least 5 characters")
    .trim(),
});

export const recordPaymentSchema = z.object({
  utr: z.string().min(3, "UTR is required").trim(),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().optional(),
  status: z
    .enum([
      "DRAFT",
      "APPLIED",
      "SANCTIONED",
      "REJECTED",
      "DISBURSED",
      "ACTIVE",
      "CLOSED",
    ])
    .optional(),
});
