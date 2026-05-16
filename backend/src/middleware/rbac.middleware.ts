import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";

export const authorize =
  (...roles: string[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, "Unauthorized"));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(new ApiError(403, "Access forbidden: insufficient permissions"));
      return;
    }

    next();
  };

export const authorizeRoles = authorize;
