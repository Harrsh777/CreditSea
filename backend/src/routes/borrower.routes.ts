import { Router } from "express";
import {
  getProfile,
  upsertProfile,
  updateCreditScore,
  uploadDocument,
  upload,
} from "../controllers/borrower.controller";
import {
  getNotifications,
  markNotificationsRead,
  getRepaymentCalendar,
} from "../controllers/borrower-features.controller";
import {
  listBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
  setDefaultBankAccount,
} from "../controllers/bank-account.controller";
import {
  bankAccountSchema,
  updateBankAccountSchema,
} from "../validators/loan-features.validator";
import { protect } from "../middleware/auth.middleware";
import { authorize } from "../middleware/rbac.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  borrowerProfileSchema,
  creditScoreSchema,
  uploadDocumentSchema,
} from "../validators/borrower.validator";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(protect, authorize("BORROWER"));

router.get("/profile", asyncHandler(getProfile));

router.post(
  "/profile",
  validate(borrowerProfileSchema),
  asyncHandler(upsertProfile)
);

router.patch(
  "/credit-score",
  validate(creditScoreSchema),
  asyncHandler(updateCreditScore)
);

router.post(
  "/upload",
  upload.single("file"),
  validate(uploadDocumentSchema),
  asyncHandler(uploadDocument)
);

router.get("/notifications", asyncHandler(getNotifications));
router.patch("/notifications/read", asyncHandler(markNotificationsRead));
router.get("/repayment-calendar", asyncHandler(getRepaymentCalendar));

router.get("/bank-accounts", asyncHandler(listBankAccounts));
router.post(
  "/bank-accounts",
  validate(bankAccountSchema),
  asyncHandler(createBankAccount)
);
router.patch(
  "/bank-accounts/:id",
  validate(updateBankAccountSchema),
  asyncHandler(updateBankAccount)
);
router.delete("/bank-accounts/:id", asyncHandler(deleteBankAccount));
router.patch(
  "/bank-accounts/:id/default",
  asyncHandler(setDefaultBankAccount)
);

export default router;
