import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { iconProps } from "./icons.ts";

/** Dark pill at the top for 2.5 s. Change `id` to show the same message again. */
export function Toast({ message, id }: { message: string | null; id: number }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!message || id === 0) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 2500);
    return () => window.clearTimeout(timer);
  }, [message, id]);

  return (
    <div className="toast" role="status" data-visible={visible || undefined}>
      {visible && message && (
        <>
          <Check {...iconProps} size={16} />
          {message}
        </>
      )}
    </div>
  );
}
