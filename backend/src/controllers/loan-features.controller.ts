import { Request, Response } from "express";
import { Loan, PRIORITY_TAGS, PriorityTag } from "../models/Loan.model";
import { InternalNote } from "../models/InternalNote.model";
import { User } from "../models/User.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import {
  applyPenaltiesForLoans,
  getPenaltyBreakdown,
} from "../services/penalty.service";

const OPS_ROLES = [
  "ADMIN",
  "SANCTION",
  "DISBURSEMENT",
  "COLLECTION",
  "SALES",
] as const;

export const getSalesStats = async (
  _req: Request,
  res: Response
): Promise<void> => {
  const [totalUsers, appliedBorrowerIds] = await Promise.all([
    User.countDocuments({ role: "BORROWER" }),
    Loan.distinct("borrowerId", { status: { $ne: "DRAFT" } }),
  ]);

  const appliedCount = appliedBorrowerIds.length;
  const notAppliedCount = Math.max(0, totalUsers - appliedCount);
  const conversionRate =
    totalUsers > 0 ? Math.round((appliedCount / totalUsers) * 100) : 0;

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);

  const [registeredThisWeek, appliedThisWeek] = await Promise.all([
    User.countDocuments({ role: "BORROWER", createdAt: { $gte: weekAgo } }),
    Loan.countDocuments({
      status: { $ne: "DRAFT" },
      createdAt: { $gte: weekAgo },
    }),
  ]);

  res.status(200).json(
    new ApiResponse(200, {
      totalUsers,
      appliedCount,
      notAppliedCount,
      conversionRate,
      registeredThisWeek,
      appliedThisWeek,
    })
  );
};

export const getLoanNotes = async (
  req: Request,
  res: Response
): Promise<void> => {
  const loan = await Loan.findById(req.params.loanId);
  if (!loan) throw new ApiError(404, "Loan not found");

  const notes = await InternalNote.find({ loanId: loan._id })
    .populate("authorId", "name email role")
    .sort({ createdAt: -1 });

  res.status(200).json(new ApiResponse(200, notes));
};

export const createLoanNote = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { content } = req.body as { content: string };
  const loan = await Loan.findById(req.params.loanId);
  if (!loan) throw new ApiError(404, "Loan not found");

  const note = await InternalNote.create({
    loanId: loan._id,
    authorId: req.user!._id,
    content: content.trim(),
  });

  const populated = await InternalNote.findById(note._id).populate(
    "authorId",
    "name email role"
  );

  res.status(201).json(
    new ApiResponse(201, populated, "Note added successfully")
  );
};

export const updateLoanNote = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { content } = req.body as { content: string };
  const note = await InternalNote.findOne({
    _id: req.params.noteId,
    loanId: req.params.loanId,
  });

  if (!note) throw new ApiError(404, "Note not found");

  const isAuthor = note.authorId.toString() === req.user!._id.toString();
  const isAdmin = req.user!.role === "ADMIN";
  if (!isAuthor && !isAdmin) {
    throw new ApiError(403, "You can only edit your own notes");
  }

  note.content = content.trim();
  await note.save();

  const populated = await InternalNote.findById(note._id).populate(
    "authorId",
    "name email role"
  );

  res.status(200).json(new ApiResponse(200, populated, "Note updated"));
};

export const deleteLoanNote = async (
  req: Request,
  res: Response
): Promise<void> => {
  const note = await InternalNote.findOne({
    _id: req.params.noteId,
    loanId: req.params.loanId,
  });

  if (!note) throw new ApiError(404, "Note not found");

  const isAuthor = note.authorId.toString() === req.user!._id.toString();
  const isAdmin = req.user!.role === "ADMIN";
  if (!isAuthor && !isAdmin) {
    throw new ApiError(403, "You can only delete your own notes");
  }

  await note.deleteOne();
  res.status(200).json(new ApiResponse(200, null, "Note deleted"));
};

export const updateLoanPriority = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { priorityTags } = req.body as { priorityTags: PriorityTag[] };

  if (!Array.isArray(priorityTags)) {
    throw new ApiError(400, "priorityTags must be an array");
  }

  const invalid = priorityTags.filter((t) => !PRIORITY_TAGS.includes(t));
  if (invalid.length) {
    throw new ApiError(400, `Invalid priority tags: ${invalid.join(", ")}`);
  }

  const loan = await Loan.findByIdAndUpdate(
    req.params.loanId,
    { priorityTags },
    { new: true }
  )
    .populate("borrowerId", "name email phone")
    .populate("sanctionedBy", "name email")
    .populate("disbursedBy", "name email");

  if (!loan) throw new ApiError(404, "Loan not found");

  res.status(200).json(new ApiResponse(200, loan, "Priority tags updated"));
};

export const getLoanPenaltyBreakdown = async (
  req: Request,
  res: Response
): Promise<void> => {
  const loan = await Loan.findById(req.params.loanId);
  if (!loan) throw new ApiError(404, "Loan not found");

  await applyPenaltiesForLoans([loan._id.toString()]);
  const refreshed = await Loan.findById(loan._id);
  if (!refreshed) throw new ApiError(404, "Loan not found");

  res.status(200).json(
    new ApiResponse(200, getPenaltyBreakdown(refreshed))
  );
};

export { OPS_ROLES };
