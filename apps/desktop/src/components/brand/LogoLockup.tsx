/** The kick-off mark and the FootConnect wordmark, in one colour. */
export function LogoLockup() {
  return (
    <div className="flex h-9 items-center gap-2.5 px-1">
      <img src="/logo-mark.svg" alt="" width={28} height={28} className="size-7 shrink-0" />
      <span className="font-heading text-[22px] leading-none font-bold text-sidebar-foreground">
        FootConnect
      </span>
    </div>
  );
}
