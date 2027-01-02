import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { addWeeks, isoWeekOf, weekDates, weekNumber } from "../../shared/week.ts";
import { iconProps } from "../components/icons.ts";
import { today, weekRange } from "./format.ts";

/** "Deze week", "Volgende week", "Vorige week" or "Week 53", for the switch's label. */
export function relativeWeek(week: string): string {
  const thisWeek = isoWeekOf(today());
  if (week === thisWeek) return "Deze week";
  if (week === addWeeks(thisWeek, 1)) return "Volgende week";
  if (week === addWeeks(thisWeek, -1)) return "Vorige week";
  return `Week ${weekNumber(week)}`;
}

/** The arrows with the week and its dates, on Week and on Boodschappen; `children` go right. */
export function WeekSwitch({
  week,
  disabled = false,
  onWeek,
  children,
}: {
  week: string;
  disabled?: boolean;
  onWeek: (week: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="shopping-week week-switch">
      <button
        type="button"
        className="icon-button"
        aria-label="Vorige week"
        disabled={disabled}
        onClick={() => onWeek(addWeeks(week, -1))}
      >
        <ChevronLeft {...iconProps} size={20} />
      </button>
      <p className="shopping-range">
        <strong>{relativeWeek(week)}</strong>
        <span>{weekRange(weekDates(week))}</span>
      </p>
      <button
        type="button"
        className="icon-button"
        aria-label="Volgende week"
        disabled={disabled}
        onClick={() => onWeek(addWeeks(week, 1))}
      >
        <ChevronRight {...iconProps} size={20} />
      </button>
      {children}
    </div>
  );
}
