import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import { AuthUser } from "../types/express";

interface JwtPayload {
  _id: string;
  name: string;
  email: string;
  role: AuthUser["role"];
}

export const protect = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next(new ApiError(401, "Unauthorized"));
    return;
  }

  const token = authHeader.split(" ")[1];

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error("JWT_SECRET is not configured");
    }

    const decoded = jwt.verify(token, secret) as JwtPayload;

    req.user = {
      _id: new mongoose.Types.ObjectId(decoded._id),
      name: decoded.name,
      email: decoded.email,
      role: decoded.role,
    };

    next();
  } catch {
    next(new ApiError(401, "Unauthorized"));
  }
};

export const authenticateUser = protect;
