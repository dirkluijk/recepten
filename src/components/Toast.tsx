import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { iconProps } from "./icons.ts";

/**
 * Dark pill at the top for 2.5 s. Change `id` to show the same message again; a null message hides
 * it at once. With an action ("Ongedaan maken") it stays as long as `duration`.
 */
export function Toast({
  message,
  id,
  action,
  duration = 2500,
}: {
  message: string | null;
  id: number;
  action?: { label: string; onClick: () => void };
  duration?: number;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!message || id === 0) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), duration);
    return () => window.clearTimeout(timer);
  }, [message, id, duration]);

  const shown = visible && message;
  return (
    <div className="toast" role="status" data-visible={shown ? true : undefined}>
      {shown && (
        <>
          <Check {...iconProps} size={16} />
          {message}
          {action && (
            <button type="button" className="toast-action" onClick={action.onClick}>
              {action.label}
            </button>
          )}
        </>
      )}
    </div>
  );
}
