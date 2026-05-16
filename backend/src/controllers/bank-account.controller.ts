import { Request, Response } from "express";
import { BankAccount } from "../models/BankAccount.model";
import { Loan } from "../models/Loan.model";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";

function maskAccountNumber(num: string): string {
  if (num.length <= 4) return "****";
  return `****${num.slice(-4)}`;
}

function formatAccount(account: {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  isDefault: boolean;
  _id: unknown;
  userId: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    _id: account._id,
    userId: account.userId,
    accountHolderName: account.accountHolderName,
    bankName: account.bankName,
    accountNumber: account.accountNumber,
    accountNumberMasked: maskAccountNumber(account.accountNumber),
    ifscCode: account.ifscCode,
    isDefault: account.isDefault,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}

export const listBankAccounts = async (
  req: Request,
  res: Response
): Promise<void> => {
  const accounts = await BankAccount.find({ userId: req.user!._id }).sort({
    isDefault: -1,
    createdAt: -1,
  });

  res.status(200).json(
    new ApiResponse(200, accounts.map(formatAccount))
  );
};

export const createBankAccount = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const { accountHolderName, bankName, accountNumber, ifscCode, isDefault } =
    req.body;

  const existing = await BankAccount.findOne({ userId, accountNumber });
  if (existing) {
    throw new ApiError(409, "This account number is already registered");
  }

  const count = await BankAccount.countDocuments({ userId });
  const shouldDefault = isDefault ?? count === 0;

  if (shouldDefault) {
    await BankAccount.updateMany({ userId }, { isDefault: false });
  }

  const account = await BankAccount.create({
    userId,
    accountHolderName,
    bankName,
    accountNumber,
    ifscCode: ifscCode.toUpperCase(),
    isDefault: shouldDefault,
  });

  res.status(201).json(
    new ApiResponse(201, formatAccount(account), "Bank account added")
  );
};

export const updateBankAccount = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const account = await BankAccount.findOne({
    _id: req.params.id,
    userId,
  });

  if (!account) throw new ApiError(404, "Bank account not found");

  const { accountHolderName, bankName, accountNumber, ifscCode, isDefault } =
    req.body;

  if (accountNumber && accountNumber !== account.accountNumber) {
    const dup = await BankAccount.findOne({
      userId,
      accountNumber,
      _id: { $ne: account._id },
    });
    if (dup) throw new ApiError(409, "This account number is already registered");
    account.accountNumber = accountNumber;
  }

  if (accountHolderName) account.accountHolderName = accountHolderName;
  if (bankName) account.bankName = bankName;
  if (ifscCode) account.ifscCode = ifscCode.toUpperCase();

  if (isDefault === true) {
    await BankAccount.updateMany({ userId }, { isDefault: false });
    account.isDefault = true;
  } else if (isDefault === false && account.isDefault) {
    const others = await BankAccount.countDocuments({
      userId,
      _id: { $ne: account._id },
    });
    if (others === 0) {
      throw new ApiError(400, "At least one default account is required");
    }
    account.isDefault = false;
  }

  await account.save();
  res.status(200).json(
    new ApiResponse(200, formatAccount(account), "Bank account updated")
  );
};

export const deleteBankAccount = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const account = await BankAccount.findOne({ _id: req.params.id, userId });

  if (!account) throw new ApiError(404, "Bank account not found");

  const activeLoan = await Loan.findOne({
    borrowerId: userId,
    bankAccountId: account._id,
    status: { $in: ["SANCTIONED", "DISBURSED", "ACTIVE"] },
  });

  if (activeLoan) {
    throw new ApiError(
      400,
      "Cannot delete account linked to an active or sanctioned loan"
    );
  }

  const wasDefault = account.isDefault;
  await account.deleteOne();

  if (wasDefault) {
    const next = await BankAccount.findOne({ userId }).sort({ createdAt: -1 });
    if (next) {
      next.isDefault = true;
      await next.save();
    }
  }

  res.status(200).json(new ApiResponse(200, null, "Bank account deleted"));
};

export const setDefaultBankAccount = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const account = await BankAccount.findOne({ _id: req.params.id, userId });

  if (!account) throw new ApiError(404, "Bank account not found");

  await BankAccount.updateMany({ userId }, { isDefault: false });
  account.isDefault = true;
  await account.save();

  res.status(200).json(
    new ApiResponse(200, formatAccount(account), "Default account updated")
  );
};
