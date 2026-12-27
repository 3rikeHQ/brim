export type CodePurpose = "verify" | "reset";
export type SendCode = (email: string, code: string, purpose: CodePurpose) => Promise<void>;

// Worded like the code emails Gmail and Apple Mail already recognise
// (GitHub, Google): "verification code" in the subject, the code alone on its
// own line, and how long it lasts. That is what lets the inbox show a
// "Copy code" button and offer the code for autofill.
const MESSAGES = {
  verify: {
    subject: "Your Brim verification code",
    lead: "Here is your Brim verification code:",
  },
  reset: {
    subject: "Your Brim verification code to reset your password",
    lead: "Here is your Brim password reset code:",
  },
};

const FOOTER = "This code is valid for 10 minutes and can only be used once.";
const IGNORE = "If you did not ask for it, you can ignore this email.";

export function codeEmail(code: string, purpose: CodePurpose) {
  const message = MESSAGES[purpose];
  const text = `${message.lead}\n\n${code}\n\n${FOOTER}\n${IGNORE}`;
  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111">
<div style="max-width:480px;margin:0 auto">
<p style="font-size:16px;margin:0 0 16px">${message.lead}</p>
<p style="font-size:32px;font-weight:600;letter-spacing:6px;margin:0 0 16px">${code}</p>
<p style="font-size:14px;margin:0 0 8px">${FOOTER}</p>
<p style="font-size:13px;color:#666;margin:0">${IGNORE}</p>
</div>
</body></html>`;
  return { subject: message.subject, text, html };
}

/** Sends an emailed code with Resend. */
export function resendCodes(options: { apiKey: string; from: string; origin?: string }): SendCode {
  const origin = options.origin || "https://brim.3rike.com";
  return async (email, code, purpose) => {
    const { subject, text, html } = codeEmail(code, purpose);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: options.from,
        to: [email],
        subject,
        text,
        html,
        // Draft standard (draft-goto-otp-token) naming the code and the site it
        // is for. No inbox reads it yet; harmless until one does.
        headers: { "OTP-Token": `"${code}"; origin="${origin}"` },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Resend answered ${response.status}`);
  };
}
