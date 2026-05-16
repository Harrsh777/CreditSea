import { Request, Response } from "express";
import multer from "multer";
import { isSupabaseConfigured } from "../config/supabase";
import { BorrowerProfile } from "../models/BorrowerProfile.model";
import { DocumentModel } from "../models/Document.model";
import { uploadToSupabase } from "../services/storage.service";
import { validateBorrower } from "../services/bre.service";
import { ApiError } from "../utils/ApiError";
import { ApiResponse } from "../utils/ApiResponse";

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/jpg", "application/pdf"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG, and PDF files are allowed"));
    }
  },
});

export const getProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  const profile = await BorrowerProfile.findOne({ userId: req.user!._id });
  if (!profile) {
    res.status(200).json(new ApiResponse(200, null));
    return;
  }
  res.status(200).json(new ApiResponse(200, profile));
};

export const updateCreditScore = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const { creditScore } = req.body;

  let profile = await BorrowerProfile.findOne({ userId });
  if (!profile) {
    throw new ApiError(
      400,
      "Complete your personal details before adding a credit score"
    );
  }

  profile.creditScore = creditScore;
  await profile.save();

  res.status(200).json(
    new ApiResponse(200, profile, "Credit score saved successfully")
  );
};

export const upsertProfile = async (
  req: Request,
  res: Response
): Promise<void> => {
  const userId = req.user!._id;
  const { pan, dob, monthlySalary, employmentType, creditScore } = req.body;

  let profile = await BorrowerProfile.findOne({ userId });

  if (profile) {
    profile.pan = pan;
    profile.dob = dob;
    profile.monthlySalary = monthlySalary;
    profile.employmentType = employmentType;
    if (creditScore !== undefined) {
      profile.creditScore = creditScore;
    }
    profile.profileComplete = false;
    await profile.save();
  } else {
    profile = await BorrowerProfile.create({
      userId,
      pan,
      dob,
      monthlySalary,
      employmentType,
      creditScore,
      profileComplete: false,
    });
  }

  const breResult = validateBorrower(profile);
  if (!breResult.passed) {
    throw new ApiError(400, breResult.reason!);
  }

  profile.profileComplete = true;
  await profile.save();

  res.status(200).json(
    new ApiResponse(200, profile, "Profile saved and validated successfully")
  );
};

export const uploadDocument = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.file) {
    throw new ApiError(400, "No file uploaded");
  }

  if (!isSupabaseConfigured()) {
    throw new ApiError(
      503,
      "Document upload is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env."
    );
  }

  const { fileType, loanId } = req.body;
  const borrowerId = req.user!._id.toString();

  const result = await uploadToSupabase(req.file.buffer, {
    borrowerId,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
  });

  const document = await DocumentModel.create({
    borrowerId,
    loanId: loanId || undefined,
    fileUrl: result.fileUrl,
    fileType,
    storagePath: result.storagePath,
  });

  res.status(201).json(
    new ApiResponse(
      201,
      { fileUrl: document.fileUrl, document },
      "Document uploaded successfully"
    )
  );
};
