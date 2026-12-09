import { createFileRoute } from "@tanstack/react-router";
import { parseScheduleSearch } from "@/lib/scheduleSearch";
import { ScheduleView } from "@/views/ScheduleView";

export const Route = createFileRoute("/_authenticated/schedule")({
  validateSearch: parseScheduleSearch,
  component: ScheduleView,
});
