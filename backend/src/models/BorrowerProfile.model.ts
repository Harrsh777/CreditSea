import mongoose, { Document, Schema, Types } from "mongoose";

export const EMPLOYMENT_TYPES = [
  "SALARIED",
  "SELF_EMPLOYED",
  "UNEMPLOYED",
] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export interface IBorrowerProfile extends Document {
  userId: Types.ObjectId;
  pan: string;
  dob: Date;
  monthlySalary: number;
  employmentType: EmploymentType;
  creditScore?: number;
  profileComplete: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const borrowerProfileSchema = new Schema<IBorrowerProfile>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    pan: {
      type: String,
      required: true,
      uppercase: true,
      match: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
    },
    dob: { type: Date, required: true },
    monthlySalary: { type: Number, required: true },
    employmentType: {
      type: String,
      enum: EMPLOYMENT_TYPES,
      required: true,
    },
    creditScore: {
      type: Number,
      min: 300,
      max: 900,
    },
    profileComplete: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const BorrowerProfile = mongoose.model<IBorrowerProfile>(
  "BorrowerProfile",
  borrowerProfileSchema
);
