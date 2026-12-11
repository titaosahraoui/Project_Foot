import type { Ref } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { summaryTitle, type FieldProblem } from "@/lib/formProblems";

interface FormErrorSummaryProps {
  problems: readonly FieldProblem[];
  /** What the form does, after "to": "create this Pitch". */
  action: string;
  /** The form focuses the summary after a failed submit with two or more problems. */
  ref?: Ref<HTMLDivElement>;
}

/**
 * The problems of a form that failed to submit, each a link to its field.
 * With a single problem the field's own message is enough, so this renders nothing.
 */
export function FormErrorSummary({ problems, action, ref }: FormErrorSummaryProps) {
  if (problems.length < 2) return null;
  return (
    <Alert ref={ref} variant="destructive" tabIndex={-1} className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <AlertTitle>{summaryTitle(problems.length, action)}</AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-1">
          {problems.map((problem) => (
            <li key={problem.field}>
              <a
                href={`#${problem.field}`}
                className="underline underline-offset-4"
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById(problem.field)?.focus();
                }}
              >
                {problem.message}
              </a>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
