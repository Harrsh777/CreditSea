import { Router } from "express";
import { getPublicStats } from "../controllers/stats.controller";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.get("/stats", asyncHandler(getPublicStats));

export default router;
