/** One problem with a form field. `field` is the form's key for the input, so the screen can focus it. */
export interface FieldProblem {
  field: string;
  message: string;
}

/** A form's values checked before submit: the input to send, or what to fix. */
export type FormCheck<T> = { ok: true; input: T } | { ok: false; problems: FieldProblem[] };

/** The message for one field, if it has a problem. */
export function problemFor(problems: readonly FieldProblem[], field: string): string | undefined {
  return problems.find((p) => p.field === field)?.message;
}

/** What a screen reader hears after a failed submit: "3 problems to fix". */
export function problemCountAnnouncement(count: number): string {
  return `${count} ${count === 1 ? "problem" : "problems"} to fix`;
}
