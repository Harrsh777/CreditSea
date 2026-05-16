import { Router } from "express";
import {
  getSanctionedLoans,
  disburseLoan,
} from "../controllers/disbursement.controller";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(protect, authorize("DISBURSEMENT", "ADMIN"));

router.get("/loans", asyncHandler(getSanctionedLoans));
router.patch("/:id/disburse", asyncHandler(disburseLoan));

export default router;
