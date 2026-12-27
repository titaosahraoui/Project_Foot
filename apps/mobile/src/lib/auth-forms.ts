import {
  DISPLAY_NAME_MAX_LENGTH,
  emailSchema,
  loginSchema,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@footconnect/shared";
import type { FieldProblem, FormCheck } from "./form-problems";

function emailProblem(email: string): FieldProblem | undefined {
  if (!email.trim()) return { field: "email", message: "Enter your email address." };
  if (!emailSchema.safeParse(email).success) {
    return { field: "email", message: "Enter an email address like name@example.com." };
  }
  return undefined;
}

/** The one display-name check: trimmed, 1 to 50 characters. */
export function displayNameProblem(displayName: string): string | undefined {
  const length = displayName.trim().length;
  if (length === 0) return "Enter your name.";
  if (length > DISPLAY_NAME_MAX_LENGTH) return `Use ${DISPLAY_NAME_MAX_LENGTH} characters or fewer.`;
  return undefined;
}

/** The sign-in form's values, checked before they go to the API. */
export function checkSignIn(v: { email: string; password: string }): FormCheck<LoginInput> {
  const problems: FieldProblem[] = [];
  const email = emailProblem(v.email);
  if (email) problems.push(email);
  if (!v.password) problems.push({ field: "password", message: "Enter your password." });
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, input: loginSchema.parse({ email: v.email, password: v.password }) };
}

/** The rules a new password is held to. */
export function newPasswordProblem(password: string): string | undefined {
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `Use ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  return undefined;
}

/** The register form's values, checked in the order of its fields. */
export function checkRegister(v: {
  displayName: string;
  email: string;
  password: string;
}): FormCheck<RegisterInput> {
  const problems: FieldProblem[] = [];
  const name = displayNameProblem(v.displayName);
  if (name) problems.push({ field: "displayName", message: name });
  const email = emailProblem(v.email);
  if (email) problems.push(email);
  const password = newPasswordProblem(v.password);
  if (password) problems.push({ field: "password", message: password });
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    input: registerSchema.parse({ displayName: v.displayName, email: v.email, password: v.password }),
  };
}
