import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { buildCommandItems, type CommandItem as PaletteItem } from "@/lib/commandItems";
import { queryKeys } from "@/lib/queryKeys";

const CommandMenuContext = createContext<{ open: () => void } | null>(null);

/** Opens the command palette from anywhere inside `OwnerShell`. */
export function useCommandMenu(): { open: () => void } {
  const context = useContext(CommandMenuContext);
  if (!context) throw new Error("useCommandMenu must be used inside CommandMenuProvider");
  return context;
}

/** Holds the command palette for the owner pages and opens it on Ctrl+K (Cmd+K on a Mac keyboard). */
export function CommandMenuProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const value = useMemo(() => ({ open: () => setOpen(true) }), []);
  return (
    <CommandMenuContext.Provider value={value}>
      {children}
      <CommandPalette open={open} onOpenChange={setOpen} />
    </CommandMenuContext.Provider>
  );
}

const GROUPS = ["Go to", "Pitches", "Create"] as const;

function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { newBooking } = useBookingPanels();
  const { data: pitches } = useQuery({
    queryKey: queryKeys.myPitches(),
    queryFn: () => api.getMyPitches(),
    enabled: open && !!user,
  });
  const items = buildCommandItems({ roles: user?.roles, pitches: pitches ?? [] });

  function select(item: PaletteItem) {
    onOpenChange(false);
    if (item.to === null) newBooking();
    else if (item.group === "Pitches") void navigate({ to: item.to, params: item.params });
    else void navigate({ to: item.to });
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search" description="Search pages and Pitches">
      <Command>
        <CommandInput placeholder="Search pages and Pitches" />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          {GROUPS.map((group) => {
            const groupItems = items.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <CommandGroup key={group} heading={group}>
                {groupItems.map((item) => (
                  <CommandItem key={item.id} value={item.id} keywords={[item.label]} onSelect={() => select(item)}>
                    {item.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            );
          })}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
