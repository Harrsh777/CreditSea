import { IBorrowerProfile } from "../models/BorrowerProfile.model";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

function calculateAge(dob: Date): number {
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

export function validateBorrower(profile: IBorrowerProfile): {
  passed: boolean;
  reason?: string;
} {
  const age = calculateAge(profile.dob);
  if (age < 23 || age > 50) {
    return { passed: false, reason: "Age must be between 23 and 50 years" };
  }

  if (profile.monthlySalary < 25000) {
    return {
      passed: false,
      reason: "Monthly salary must be at least ₹25,000",
    };
  }

  if (!PAN_REGEX.test(profile.pan)) {
    return { passed: false, reason: "Invalid PAN format" };
  }

  if (profile.employmentType === "UNEMPLOYED") {
    return { passed: false, reason: "Unemployed applicants are not eligible" };
  }

  return { passed: true };
}
