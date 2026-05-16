import { z } from "zod";
import { PRIORITY_TAGS } from "../models/Loan.model";

export const createNoteSchema = z.object({
  content: z.string().min(1, "Note cannot be empty").max(2000),
});

export const updateNoteSchema = createNoteSchema;

export const updatePrioritySchema = z.object({
  priorityTags: z.array(z.enum(PRIORITY_TAGS)),
});

export const bankAccountSchema = z.object({
  accountHolderName: z.string().min(2).max(100),
  bankName: z.string().min(2).max(100),
  accountNumber: z
    .string()
    .regex(/^\d{9,18}$/, "Account number must be 9–18 digits"),
  ifscCode: z
    .string()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/i, "Invalid IFSC format")
    .transform((v) => v.toUpperCase()),
  isDefault: z.boolean().optional(),
});

export const updateBankAccountSchema = z.object({
  accountHolderName: z.string().min(2).max(100).optional(),
  bankName: z.string().min(2).max(100).optional(),
  accountNumber: z
    .string()
    .regex(/^\d{9,18}$/)
    .optional(),
  ifscCode: z
    .string()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/i)
    .transform((v) => v.toUpperCase())
    .optional(),
  isDefault: z.boolean().optional(),
});
