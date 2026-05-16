import mongoose, { Document, Schema, Types } from "mongoose";

export const NOTIFICATION_TYPES = [
  "LOAN_APPROVED",
  "LOAN_REJECTED",
  "PAYMENT_RECORDED",
  "PAYMENT_OVERDUE",
  "LOAN_DISBURSED",
  "LOAN_CLOSED",
  "LOAN_APPLIED",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface INotification extends Document {
  userId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  loanId?: Types.ObjectId;
  read: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    loanId: { type: Schema.Types.ObjectId, ref: "Loan" },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>(
  "Notification",
  notificationSchema
);
