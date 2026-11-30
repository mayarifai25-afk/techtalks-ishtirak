export const authRateLimitPolicy = {
  emailOtpSend: { maximum: 3, windowSeconds: 60 },
  phoneOtpSend: { maximum: 3, windowSeconds: 60 },
  otpVerify: { maximum: 5, windowSeconds: 600 },
  passwordLogin: { maximum: 5, windowSeconds: 60 },
} as const;
