import { Router } from "express";
import {
  applyLoan,
  getMyLoans,
  getSalesLeads,
  getAllLoansAdmin,
  getAllUsersAdmin,
} from "../controllers/loan.controller";
import { getLoanDetail } from "../controllers/borrower-features.controller";
import { getAuditLogs, getFraudAlerts } from "../controllers/admin-features.controller";
import { loanOpsRouter, salesStatsRouter } from "./loan-features.routes";
import { createOperationsUser } from "../controllers/auth.controller";
import { createOperationsUserSchema } from "../validators/auth.validator";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validate.middleware";
import { applyLoanSchema } from "../validators/loan.validator";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(loanOpsRouter);

router.post(
  "/apply",
  protect,
  authorize("BORROWER"),
  validate(applyLoanSchema),
  asyncHandler(applyLoan)
);

router.get(
  "/my-loans",
  protect,
  authorize("BORROWER"),
  asyncHandler(getMyLoans)
);

router.get(
  "/:id/detail",
  protect,
  authorize("BORROWER"),
  asyncHandler(getLoanDetail)
);

const salesRouter = Router();
salesRouter.use(salesStatsRouter);
salesRouter.get(
  "/leads",
  protect,
  authorize("SALES", "ADMIN"),
  asyncHandler(getSalesLeads)
);

const adminRouter = Router();
adminRouter.get(
  "/loans",
  protect,
  authorize("ADMIN"),
  asyncHandler(getAllLoansAdmin)
);
adminRouter.get(
  "/users",
  protect,
  authorize("ADMIN"),
  asyncHandler(getAllUsersAdmin)
);
adminRouter.post(
  "/users",
  protect,
  authorize("ADMIN"),
  validate(createOperationsUserSchema),
  asyncHandler(createOperationsUser)
);
adminRouter.get(
  "/audit-logs",
  protect,
  authorize("ADMIN"),
  asyncHandler(getAuditLogs)
);
adminRouter.get(
  "/fraud-alerts",
  protect,
  authorize("ADMIN"),
  asyncHandler(getFraudAlerts)
);

export { salesRouter, adminRouter };
export default router;
