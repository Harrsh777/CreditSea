import { Router } from "express";
import {
  getSalesStats,
  getLoanNotes,
  createLoanNote,
  updateLoanNote,
  deleteLoanNote,
  updateLoanPriority,
  getLoanPenaltyBreakdown,
} from "../controllers/loan-features.controller";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  createNoteSchema,
  updateNoteSchema,
  updatePrioritySchema,
} from "../validators/loan-features.validator";
import { asyncHandler } from "../utils/asyncHandler";

export const salesStatsRouter = Router();
salesStatsRouter.get(
  "/stats",
  protect,
  authorize("SALES", "ADMIN"),
  asyncHandler(getSalesStats)
);

export const loanOpsRouter = Router();

loanOpsRouter.get(
  "/:loanId/notes",
  protect,
  authorize("ADMIN", "SANCTION", "DISBURSEMENT", "COLLECTION", "SALES"),
  asyncHandler(getLoanNotes)
);
loanOpsRouter.post(
  "/:loanId/notes",
  protect,
  authorize("ADMIN", "SANCTION", "DISBURSEMENT", "COLLECTION", "SALES"),
  validate(createNoteSchema),
  asyncHandler(createLoanNote)
);
loanOpsRouter.patch(
  "/:loanId/notes/:noteId",
  protect,
  authorize("ADMIN", "SANCTION", "DISBURSEMENT", "COLLECTION", "SALES"),
  validate(updateNoteSchema),
  asyncHandler(updateLoanNote)
);
loanOpsRouter.delete(
  "/:loanId/notes/:noteId",
  protect,
  authorize("ADMIN", "SANCTION", "DISBURSEMENT", "COLLECTION", "SALES"),
  asyncHandler(deleteLoanNote)
);

loanOpsRouter.patch(
  "/:loanId/priority",
  protect,
  authorize("ADMIN", "SANCTION"),
  validate(updatePrioritySchema),
  asyncHandler(updateLoanPriority)
);

loanOpsRouter.get(
  "/:loanId/penalty",
  protect,
  authorize("ADMIN", "SANCTION", "DISBURSEMENT", "COLLECTION"),
  asyncHandler(getLoanPenaltyBreakdown)
);
