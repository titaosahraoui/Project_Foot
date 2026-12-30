import type { UserRole } from "@footconnect/shared";
import { getAdminNavItems, getOwnerNavItems, isPitchOwner, type NavPath } from "./ownerNavigation";

/** One entry in the command palette (Ctrl+K): a page, a Pitch, or something to create. */
export type CommandItem =
  | { id: string; group: "Go to"; label: string; to: NavPath }
  | { id: string; group: "Pitches"; label: string; to: "/pitches/$id"; params: { id: string } }
  | { id: string; group: "Create"; label: string; to: "/pitches/new" | "/tournaments/new" }
  /** Opens the New booking panel over the current page. */
  | { id: "create:booking"; group: "Create"; label: string; to: null };

/**
 * The palette's entries in the order it shows them: the pages the account can open (the Admin
 * pages for Admins only), then the owner's Pitches by name, then New booking and New tournament (a Pitch Owner with a Pitch) and New Pitch.
 */
export function buildCommandItems(input: {
  roles?: readonly UserRole[];
  pitches: readonly { id: string; name: string }[];
}): CommandItem[] {
  const pages: CommandItem[] = [...getOwnerNavItems(input.roles), ...getAdminNavItems(input.roles)].map((item) => ({
    id: `go:${item.to}`,
    group: "Go to",
    label: item.label,
    to: item.to,
  }));
  const pitches: CommandItem[] = [...input.pitches]
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
    .map((pitch) => ({
      id: `pitch:${pitch.id}`,
      group: "Pitches",
      label: pitch.name,
      to: "/pitches/$id",
      params: { id: pitch.id },
    }));
  const onOwnPitches: CommandItem[] =
    isPitchOwner(input.roles) && input.pitches.length > 0
      ? [
          { id: "create:booking", group: "Create", label: "New booking", to: null },
          { id: "create:tournament", group: "Create", label: "New tournament", to: "/tournaments/new" },
        ]
      : [];
  return [...pages, ...pitches, ...onOwnPitches, { id: "create:pitch", group: "Create", label: "New Pitch", to: "/pitches/new" }];
}
