export function calculateLoan(
  principal: number,
  tenureDays: number,
  rate = 12
): {
  interestAmount: number;
  totalRepayment: number;
  outstandingAmount: number;
} {
  const SI = (principal * rate * tenureDays) / (365 * 100);
  const interestAmount = Math.round(SI * 100) / 100;
  const totalRepayment = Math.round((principal + interestAmount) * 100) / 100;

  return {
    interestAmount,
    totalRepayment,
    outstandingAmount: totalRepayment,
  };
}
