/** One problem with a form field. `field` is the input's DOM id, so the summary can focus it. */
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

/** "Fix 2 things to create this Pitch". */
export function summaryTitle(count: number, action: string): string {
  return `Fix ${count} ${count === 1 ? "thing" : "things"} to ${action}`;
}
