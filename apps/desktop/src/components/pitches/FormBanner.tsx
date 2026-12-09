/** A form's outcome line: an error (announced as an alert) or a success (announced politely). */
export function FormBanner({ kind, message }: { kind: "error" | "success"; message: string | null }) {
  if (!message) return null;
  return kind === "error" ? (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs font-semibold text-destructive">
      {message}
    </div>
  ) : (
    <div role="status" className="rounded-xl border border-success/30 bg-success/10 p-4 text-xs font-semibold text-success">
      ✓ {message}
    </div>
  );
}
