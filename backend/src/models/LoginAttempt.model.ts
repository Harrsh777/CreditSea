import mongoose, { Document, Schema } from "mongoose";

export interface ILoginAttempt extends Document {
  email: string;
  success: boolean;
  ip?: string;
  createdAt: Date;
}

const loginAttemptSchema = new Schema<ILoginAttempt>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    success: { type: Boolean, required: true },
    ip: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

loginAttemptSchema.index({ email: 1, createdAt: -1 });
loginAttemptSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export const LoginAttempt = mongoose.model<ILoginAttempt>(
  "LoginAttempt",
  loginAttemptSchema
);
