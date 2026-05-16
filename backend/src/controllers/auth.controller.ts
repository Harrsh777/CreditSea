import { Request, Response } from "express";
import { User } from "../models/User.model";
import { LoginAttempt } from "../models/LoginAttempt.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";
import { signToken } from "../utils/jwt";

export const register = async (req: Request, res: Response): Promise<void> => {
  const { name, email, password, phone } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, "Email already registered");
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
    role: "BORROWER",
  });

  const token = signToken({
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  });

  res.status(201).json(
    new ApiResponse(201, {
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    }, "Registration successful")
  );
};

export const login = async (req: Request, res: Response): Promise<void> => {
  const { email, password } = req.body;
  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.ip;

  const user = await User.findOne({ email }).select("+password");
  const success = !!(user && (await user.comparePassword(password)));

  await LoginAttempt.create({ email, success, ip });

  if (!success) {
    throw new ApiError(401, "Invalid email or password");
  }

  const token = signToken({
    _id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  });

  res.status(200).json(
    new ApiResponse(200, {
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    }, "Login successful")
  );
};

export const createOperationsUser = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { name, email, password, role } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, "Email already registered");
  }

  const user = await User.create({
    name,
    email,
    password,
    role,
  });

  res.status(201).json(
    new ApiResponse(
      201,
      {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      "Operations user created successfully"
    )
  );
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  const user = await User.findById(req.user!._id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  res.status(200).json(
    new ApiResponse(200, {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      createdAt: user.createdAt,
    })
  );
};
