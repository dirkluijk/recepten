import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * The print layout only renders while printing, so the page has no hidden copy of the recipe.
 * Also covers printing from the browser menu through beforeprint.
 */
export function usePrinting(): [boolean, () => void] {
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  const print = () => {
    flushSync(() => setPrinting(true));
    window.print();
  };

  return [printing, print];
}
