import { emailSchema, loginSchema, type LoginInput } from "@footconnect/shared";
import type { FieldProblem, FormCheck } from "../formProblems";

/** The sign-in form's values, checked before they go to the API. */
export function checkSignIn(v: { email: string; password: string }): FormCheck<LoginInput> {
  const problems: FieldProblem[] = [];
  if (!v.email.trim()) problems.push({ field: "login-email", message: "Enter your email address." });
  else if (!emailSchema.safeParse(v.email).success) {
    problems.push({ field: "login-email", message: "Enter an email address like name@example.com." });
  }
  if (!v.password) problems.push({ field: "login-password", message: "Enter your password." });
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: loginSchema.parse({ email: v.email, password: v.password }) };
}
