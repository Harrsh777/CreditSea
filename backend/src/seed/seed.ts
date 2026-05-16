import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { connectDB } from "../config/db";
import { User } from "../models/User.model";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const SEED_USERS = [
  { name: "Admin User", email: "admin@lms.com", role: "ADMIN" as const },
  { name: "Sales Exec", email: "sales@lms.com", role: "SALES" as const },
  {
    name: "Sanction Exec",
    email: "sanction@lms.com",
    role: "SANCTION" as const,
  },
  {
    name: "Disburse Exec",
    email: "disburse@lms.com",
    role: "DISBURSEMENT" as const,
  },
  {
    name: "Collection Exec",
    email: "collection@lms.com",
    role: "COLLECTION" as const,
  },
  {
    name: "Test Borrower",
    email: "borrower@lms.com",
    role: "BORROWER" as const,
  },
];

const PASSWORD = "Password@123";

async function seed(): Promise<void> {
  await connectDB();

  const hashedPassword = await bcrypt.hash(PASSWORD, 12);

  for (const userData of SEED_USERS) {
    const result = await User.updateOne(
      { email: userData.email },
      {
        $set: {
          name: userData.name,
          email: userData.email,
          role: userData.role,
          password: hashedPassword,
        },
      },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      console.log(`✓ Created user: ${userData.email} (${userData.role})`);
    } else {
      console.log(`✓ Updated user: ${userData.email} (${userData.role})`);
    }
  }

  console.log("\nSeed completed successfully.");
  console.log("Default password for all users: Password@123");

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
