import { SvgXml } from "react-native-svg";

// The kick-off mark. The masters live in packages/ui/brand/ (see its README).
const KICKOFF_MARK = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="16" fill="#C3F400"/>
  <path d="M32 0v13.5M32 50.5V64" fill="none" stroke="#0A0F0A" stroke-width="7"/>
  <circle cx="32" cy="32" r="15" fill="none" stroke="#0A0F0A" stroke-width="7"/>
  <circle cx="32" cy="32" r="5.5" fill="#0A0F0A"/>
</svg>`;

// Lines only, in lime, for one-colour use on dark surfaces.
const KICKOFF_MARK_MONO = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <path d="M32 0v13.5M32 50.5V64" fill="none" stroke="#C3F400" stroke-width="7"/>
  <circle cx="32" cy="32" r="15" fill="none" stroke="#C3F400" stroke-width="7"/>
  <circle cx="32" cy="32" r="5.5" fill="#C3F400"/>
</svg>`;

export function Logo({ size = 64, mono = false }: { size?: number; mono?: boolean }) {
  return <SvgXml xml={mono ? KICKOFF_MARK_MONO : KICKOFF_MARK} width={size} height={size} />;
}
