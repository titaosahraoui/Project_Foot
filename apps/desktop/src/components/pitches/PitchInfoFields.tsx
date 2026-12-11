import type { PitchSurface } from "@footconnect/shared";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { problemFor, type FieldProblem } from "@/lib/formProblems";
import { AMENITY_LABELS, AMENITY_OPTIONS, parseMapPosition, SURFACE_OPTIONS, type PitchInfoForm } from "@/lib/pitchForm";

interface PitchInfoFieldsProps {
  value: PitchInfoForm;
  onChange: (patch: Partial<PitchInfoForm>) => void;
  /** Prefixes the field ids ("new-pitch", "pitch-details"), so each form's labels and problems point at its own inputs. */
  idPrefix: string;
  /** Shown only once the owner has tried to submit. */
  problems: readonly FieldProblem[];
}

/** aria-describedby for a field: its help text, then its problem when it has one. */
function describedBy(...ids: (string | false | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

/** What the Pitch is and where it is: shared by New Pitch and the Details tab. */
export function PitchInfoFields({ value, onChange, idPrefix, problems }: PitchInfoFieldsProps) {
  const id = (field: string) => `${idPrefix}-${field}`;
  const problem = (field: string) => problemFor(problems, id(field));
  const position = parseMapPosition(value.mapPosition);

  function toggleAmenity(amenity: string, checked: boolean) {
    onChange({ amenities: checked ? [...value.amenities, amenity] : value.amenities.filter((a) => a !== amenity) });
  }

  const text = (field: "name" | "address" | "city", label: string, autoComplete?: string) => (
    <Field data-invalid={!!problem(field)}>
      <FieldLabel htmlFor={id(field)}>{label}</FieldLabel>
      <Input
        id={id(field)}
        value={value[field]}
        autoComplete={autoComplete ?? "off"}
        onChange={(e) => onChange({ [field]: e.target.value })}
        aria-invalid={!!problem(field)}
        aria-describedby={describedBy(problem(field) && `${id(field)}-error`)}
      />
      {problem(field) && <FieldError id={`${id(field)}-error`}>{problem(field)}</FieldError>}
    </Field>
  );

  return (
    <>
      <FieldSet>
        <FieldLegend>About the Pitch</FieldLegend>
        <FieldGroup>
          {text("name", "Name")}

          <Field>
            <FieldLabel htmlFor={id("surface")}>Ground</FieldLabel>
            <NativeSelect
              id={id("surface")}
              className="w-full"
              value={value.surface}
              onChange={(e) => onChange({ surface: e.target.value as PitchSurface })}
            >
              {SURFACE_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>

          <Field data-invalid={!!problem("description")}>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel htmlFor={id("description")}>Description</FieldLabel>
              <span className="text-xs text-muted-foreground">Optional</span>
            </div>
            <Textarea
              id={id("description")}
              rows={3}
              value={value.description}
              onChange={(e) => onChange({ description: e.target.value })}
              aria-invalid={!!problem("description")}
              aria-describedby={describedBy(`${id("description")}-count`, problem("description") && `${id("description")}-error`)}
            />
            <FieldDescription id={`${id("description")}-count`} className="text-right tabular-nums">
              {value.description.length} / 1000
            </FieldDescription>
            {problem("description") && <FieldError id={`${id("description")}-error`}>{problem("description")}</FieldError>}
          </Field>

          <FieldSet>
            <FieldLegend variant="label">On site</FieldLegend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {AMENITY_OPTIONS.map((amenity) => (
                <Field key={amenity} orientation="horizontal">
                  <Checkbox
                    id={id(`amenity-${amenity.toLowerCase()}`)}
                    checked={value.amenities.includes(amenity)}
                    onCheckedChange={(checked) => toggleAmenity(amenity, checked)}
                  />
                  <FieldLabel htmlFor={id(`amenity-${amenity.toLowerCase()}`)} className="font-normal">
                    {AMENITY_LABELS[amenity]}
                  </FieldLabel>
                </Field>
              ))}
            </div>
          </FieldSet>
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>Where it is</FieldLegend>
        <FieldGroup>
          {text("address", "Street address", "street-address")}
          {text("city", "City", "address-level2")}

          <Field data-invalid={!!problem("map-position")}>
            <FieldLabel htmlFor={id("map-position")}>Map position</FieldLabel>
            <Input
              id={id("map-position")}
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              placeholder="36.7538, 3.0588"
              value={value.mapPosition}
              onChange={(e) => onChange({ mapPosition: e.target.value })}
              aria-invalid={!!problem("map-position")}
              aria-describedby={describedBy(`${id("map-position")}-help`, problem("map-position") && `${id("map-position")}-error`)}
            />
            <FieldDescription id={`${id("map-position")}-help`}>
              In Google Maps, right-click the Pitch and click the two numbers at the top of the menu to copy them, then paste them here.
            </FieldDescription>
            {position && !problem("map-position") && (
              <p className="text-sm text-muted-foreground tabular-nums">
                Latitude {position.lat}, longitude {position.lng}
              </p>
            )}
            {problem("map-position") && <FieldError id={`${id("map-position")}-error`}>{problem("map-position")}</FieldError>}
          </Field>
        </FieldGroup>
      </FieldSet>
    </>
  );
}
