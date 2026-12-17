import { useNavigate } from "react-router";
import type { MenuIdea } from "../../shared/types.ts";
import { saveDay } from "./api.ts";
import { celebrateFilledWeek, withSavedDay } from "./celebrate.ts";
import { dayToDraft, draftToBody } from "./DayEditor.tsx";
import { PlanSheet } from "./PlanSheet.tsx";

/** "Plan" on an idea or easy dish: pick a day (next week first) and open that week. */
export function IdeaPlanSheet({ idea, onClose }: { idea: MenuIdea; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <PlanSheet
      title={`${idea.text} op het menu`}
      onClose={onClose}
      onConfirm={async (date, menu) => {
        const day = menu.days.find((candidate) => candidate.date === date);
        if (!day) return;
        const draft = dayToDraft(day);
        const dish = {
          key: "plan",
          recipe: null,
          text: idea.text,
          url: idea.url,
          source: { kind: idea.kind, id: idea.id, amount: null },
        };
        const body = draftToBody({ ...draft, dishes: [...draft.dishes, dish] }, menu.household);
        await saveDay(date, body);
        celebrateFilledWeek(menu, withSavedDay(menu, date, body));
        onClose();
        navigate(`/weekmenu?week=${menu.week}`);
      }}
    />
  );
}
