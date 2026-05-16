import mongoose, { Document, Schema, Types } from "mongoose";

export interface IPayment extends Document {
  loanId: Types.ObjectId;
  utr: string;
  amount: number;
  paidAt: Date;
  collectedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    loanId: {
      type: Schema.Types.ObjectId,
      ref: "Loan",
      required: true,
    },
    utr: { type: String, required: true, unique: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    paidAt: { type: Date, default: Date.now },
    collectedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ loanId: 1 });

export const Payment = mongoose.model<IPayment>("Payment", paymentSchema);
