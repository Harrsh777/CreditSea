import { Request, Response } from "express";
import { AuditLog } from "../models/AuditLog.model";
import { ApiResponse } from "../utils/ApiResponse";
import { detectFraudAlerts } from "../services/fraud.service";
import {
  buildPaginatedResult,
  getPagination,
} from "../utils/pagination";

const ACTION_LABELS: Record<string, string> = {
  LOAN_SANCTIONED: "Loan Approved",
  LOAN_REJECTED: "Loan Rejected",
  LOAN_DISBURSED: "Loan Disbursed",
  PAYMENT_RECORDED: "Payment Recorded",
};

export const getAuditLogs = async (
  req: Request,
  res: Response
): Promise<void> => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 20;
  const { skip, limit: take } = getPagination(page, limit);

  const [logs, total] = await Promise.all([
    AuditLog.find()
      .populate("actorId", "name email role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take),
    AuditLog.countDocuments(),
  ]);

  const enriched = logs.map((log) => ({
    ...log.toObject(),
    actionLabel: ACTION_LABELS[log.action] ?? log.action,
  }));

  res.status(200).json(
    new ApiResponse(200, buildPaginatedResult(enriched, total, page, take))
  );
};

export const getFraudAlerts = async (
  _req: Request,
  res: Response
): Promise<void> => {
  const alerts = await detectFraudAlerts();
  res.status(200).json(new ApiResponse(200, alerts));
};
