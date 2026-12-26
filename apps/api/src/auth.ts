import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP } from "better-auth/plugins/email-otp";
import type pg from "pg";
import type { SendCode } from "./email.js";

/** Passwords, sessions, cookies and email codes are handled by Better Auth, not by us. */
export function createAuth(options: {
  pool: pg.Pool;
  secret: string;
  dashboardOrigin: string;
  sendCode: SendCode;
  /** Offers "Continue with Google" when given. */
  google?: { clientId: string; clientSecret: string };
}) {
  return betterAuth({
    database: options.pool,
    secret: options.secret,
    // The dashboard proxies /api/auth to us, so cookies are first-party there.
    baseURL: options.dashboardOrigin,
    trustedOrigins: [options.dashboardOrigin],
    // Google only links to an address that was already proven here. Otherwise anyone could
    // sign up with your address and password, and share the account once you used Google.
    socialProviders: options.google && {
      google: { ...options.google, prompt: "select_account", requireEmailVerification: true },
    },
    account: { encryptOAuthTokens: true },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      requireEmailVerification: true,
      // Whoever had the old password is signed out.
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
    },
    // Without this everyone behind the dashboard shares one limit.
    advanced: { ipAddress: { ipAddressHeaders: ["x-brim-client-ip"] } },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        storeOTP: "hashed",
        disableSignUp: true,
        overrideDefaultEmailVerification: true,
        // Codes prove an address or set a new password. They never sign anyone in alone.
        sendVerificationOTP: async ({ email, otp, type }) => {
          if (type === "email-verification") await options.sendCode(email, otp, "verify");
          if (type === "forget-password") await options.sendCode(email, otp, "reset");
        },
      }),
    ],
    disabledPaths: ["/sign-in/email-otp"],
    hooks: {
      // Anyone can sign up with somebody else's address. So until it is proven, the latest
      // sign-up sets the password, and proving it takes that password as well as the code.
      // Otherwise the owner of the address could switch on a stranger's password.
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email" && ctx.path !== "/email-otp/verify-email") return;
        const { email, password } = (ctx.body ?? {}) as { email?: unknown; password?: unknown };
        if (typeof email !== "string") return;
        const found = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase(), {
          includeAccounts: true,
        });
        const hash = found?.accounts.find(
          (account) => account.providerId === "credential",
        )?.password;
        if (ctx.path === "/sign-up/email") {
          if (!found || found.user.emailVerified || typeof password !== "string") return;
          if (password.length < 12 || password.length > 128) return;
          await ctx.context.internalAdapter.updatePassword(
            found.user.id,
            await ctx.context.password.hash(password),
          );
          await ctx.context.runInBackgroundOrAwait(
            ctx.context.options.emailVerification!.sendVerificationEmail!(
              { user: found.user, url: "", token: "" },
              ctx.request,
            ),
          );
        } else if (
          typeof password !== "string" ||
          !hash ||
          !(await ctx.context.password.verify({ hash, password }))
        ) {
          throw new APIError("BAD_REQUEST", {
            message: "That code does not match this sign-up. Create the account again.",
          });
        }
      }),
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
