import { Router } from "express";
import {
  getActiveLoans,
  recordLoanPayment,
} from "../controllers/collection.controller";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validate.middleware";
import { recordPaymentSchema } from "../validators/loan.validator";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(protect, authorize("COLLECTION", "ADMIN"));

router.get("/loans", asyncHandler(getActiveLoans));
router.post(
  "/:loanId/payment",
  validate(recordPaymentSchema),
  asyncHandler(recordLoanPayment)
);

export default router;
