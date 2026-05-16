import { Router } from "express";
import {
  getAppliedLoans,
  approveLoan,
  rejectLoan,
} from "../controllers/sanction.controller";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validate.middleware";
import { rejectLoanSchema } from "../validators/loan.validator";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(protect, authorize("SANCTION", "ADMIN"));

router.get("/loans", asyncHandler(getAppliedLoans));
router.patch("/:id/approve", asyncHandler(approveLoan));
router.patch(
  "/:id/reject",
  validate(rejectLoanSchema),
  asyncHandler(rejectLoan)
);

export default router;
