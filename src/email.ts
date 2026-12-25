export type CodePurpose = "verify" | "reset";
export type SendCode = (email: string, code: string, purpose: CodePurpose) => Promise<void>;

const MESSAGES = {
  verify: {
    subject: "Brim code",
    text: "Your Brim verification code is",
  },
  reset: {
    subject: "Brim password code",
    text: "Your code to set a new Brim password is",
  },
};

/** Sends an emailed code with Resend. */
export function resendCodes(options: { apiKey: string; from: string }): SendCode {
  return async (email, code, purpose) => {
    const message = MESSAGES[purpose];
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: options.from,
        to: [email],
        subject: `${code} is your ${message.subject}`,
        text: `${message.text} ${code}.\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  };
}
