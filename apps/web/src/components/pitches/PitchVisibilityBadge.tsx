import React from "react";

interface PitchVisibilityBadgeProps {
  isActive: boolean;
  supportedFormats?: string[];
  showExplanation?: boolean;
}

export function PitchVisibilityBadge({
  isActive,
  supportedFormats = [],
  showExplanation = false,
}: PitchVisibilityBadgeProps) {
  const hasActiveGameOptions = supportedFormats.length > 0;
  const isVisibleToPlayers = isActive && hasActiveGameOptions;

  return (
    <div className="flex flex-col gap-1">
      <div>
        {isVisibleToPlayers ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-[#00fd93]/15 text-[#00fd93] border border-[#00fd93]/30">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00fd93]" />
            Visible to Players
          </span>
        ) : !isActive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-white/5 text-[#8e9379] border border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-[#8e9379]" />
            Hidden (Pitch Inactive)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Hidden (No active Game Options)
          </span>
        )}
      </div>

      {showExplanation && (
        <div className="text-[11px] font-mono">
          {isVisibleToPlayers ? (
            <span className="text-[#00fd93]">✓ Players can see & book this Pitch</span>
          ) : !isActive ? (
            <span className="text-[#8e9379]">✕ Hidden: Pitch is deactivated</span>
          ) : (
            <span className="text-amber-400">✕ Hidden: Needs at least 1 active Game Option</span>
          )}
        </div>
      )}
    </div>
  );
}
