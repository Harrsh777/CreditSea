import jwt, { SignOptions } from "jsonwebtoken";
import { AuthUser } from "../types/express";

export const signToken = (user: {
  _id: string;
  name: string;
  email: string;
  role: AuthUser["role"];
}): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  const options: SignOptions = {
    expiresIn: (process.env.JWT_EXPIRES || "7d") as SignOptions["expiresIn"],
  };

  return jwt.sign(
    {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    secret,
    options
  );
};
