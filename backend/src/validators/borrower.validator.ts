import { z } from "zod";

export const borrowerProfileSchema = z.object({
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN format"),
  dob: z.coerce.date({ invalid_type_error: "Invalid date of birth" }),
  monthlySalary: z.coerce
    .number()
    .min(0, "Monthly salary must be a positive number"),
  employmentType: z.enum(["SALARIED", "SELF_EMPLOYED", "UNEMPLOYED"]),
  creditScore: z.coerce
    .number()
    .int("Credit score must be a whole number")
    .min(300, "CIBIL score must be at least 300")
    .max(900, "CIBIL score cannot exceed 900")
    .optional(),
});

export const creditScoreSchema = z.object({
  creditScore: z.coerce
    .number()
    .int("Credit score must be a whole number")
    .min(300, "CIBIL score must be at least 300")
    .max(900, "CIBIL score cannot exceed 900"),
});

export const uploadDocumentSchema = z.object({
  fileType: z.enum(["SALARY_SLIP", "ID_PROOF", "OTHER"]),
  loanId: z.string().optional(),
});
