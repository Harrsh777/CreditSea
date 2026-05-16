import mongoose, { Document as MongooseDoc, Schema, Types } from "mongoose";

export const FILE_TYPES = ["SALARY_SLIP", "ID_PROOF", "OTHER"] as const;

export type FileType = (typeof FILE_TYPES)[number];

export interface IDocument extends MongooseDoc {
  borrowerId: Types.ObjectId;
  loanId?: Types.ObjectId;
  fileUrl: string;
  fileType: FileType;
  storagePath: string;
  createdAt: Date;
  updatedAt: Date;
}

const documentSchema = new Schema<IDocument>(
  {
    borrowerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    loanId: { type: Schema.Types.ObjectId, ref: "Loan" },
    fileUrl: { type: String, required: true },
    fileType: {
      type: String,
      enum: FILE_TYPES,
      required: true,
    },
    storagePath: { type: String, required: true },
  },
  { timestamps: true }
);

export const DocumentModel = mongoose.model<IDocument>(
  "Document",
  documentSchema
);
