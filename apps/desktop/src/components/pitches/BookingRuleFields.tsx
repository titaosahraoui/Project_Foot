import type { BufferMinutes, LeadTimeMinutes } from "@footconnect/shared";
import { BUFFER_OPTIONS, LEAD_TIME_OPTIONS } from "@/lib/pitchForm";
import { FIELD_LABEL_CLASS, SELECT_CLASS } from "./pitchFieldStyles";

interface BookingRuleFieldsProps {
  bufferMinutes: BufferMinutes;
  leadTimeMinutes: LeadTimeMinutes;
  onBufferChange: (minutes: BufferMinutes) => void;
  onLeadTimeChange: (minutes: LeadTimeMinutes) => void;
  /** Prefixes the field ids, so each form's labels point at its own selects. */
  idPrefix: string;
}

/** The Buffer and Lead Time selects: shared by New Pitch and the Booking Settings tab. */
export function BookingRuleFields({ bufferMinutes, leadTimeMinutes, onBufferChange, onLeadTimeChange, idPrefix }: BookingRuleFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor={`${idPrefix}-buffer`} className={FIELD_LABEL_CLASS}>
            Changeover Buffer *
          </label>
          <span className="font-mono text-[11px] text-muted-foreground">Default: 0 min</span>
        </div>
        <select id={`${idPrefix}-buffer`} value={bufferMinutes} onChange={(e) => onBufferChange(Number(e.target.value) as BufferMinutes)} className={SELECT_CLASS}>
          {BUFFER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The changeover time reserved after each pending or confirmed Booking before the Pitch can be booked again.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor={`${idPrefix}-lead-time`} className={FIELD_LABEL_CLASS}>
            Booking Lead Time *
          </label>
          <span className="font-mono text-[11px] text-muted-foreground">Default: 120 min (2h)</span>
        </div>
        <select id={`${idPrefix}-lead-time`} value={leadTimeMinutes} onChange={(e) => onLeadTimeChange(Number(e.target.value) as LeadTimeMinutes)} className={SELECT_CLASS}>
          {LEAD_TIME_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <p className="text-xs leading-relaxed text-muted-foreground">
          The minimum notice between a Booking request and the start of its Slot, so you can review and confirm it before kickoff.
        </p>
      </div>
    </div>
  );
}
