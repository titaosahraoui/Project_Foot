import { useAuth } from "@/lib/auth/AuthContext";

/** Placeholder until the Today screen is ported. */
export function HomeView() {
  const { user } = useAuth();
  return (
    <main className="flex flex-1 flex-col gap-2 p-8">
      <h1 className="font-heading text-3xl uppercase">Today</h1>
      <p className="text-muted-foreground">Signed in as {user?.displayName}.</p>
    </main>
  );
}
