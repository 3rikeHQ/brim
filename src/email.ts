export type SendCode = (email: string, code: string) => Promise<void>;

/** Sends the sign-up code with Resend. */
export function resendCodes(options: { apiKey: string; from: string }): SendCode {
  return async (email, code) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: options.from,
        to: [email],
        subject: `${code} is your Brim code`,
        text: `Your Brim verification code is ${code}.\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  };
}
