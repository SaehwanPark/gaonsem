import { MathfieldElement } from "mathlive";
import { useEffect, useRef } from "react";
MathfieldElement.fontsDirectory = new URL("./fonts/", document.baseURI).href;
MathfieldElement.soundsDirectory = null;
MathfieldElement.locale = "ko";
export default function Visual({
  latex,
  change,
  locked,
}: {
  latex: string;
  change: (s: string) => void;
  locked: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(change);
  callback.current = change;
  // Only seed the editor on mount. Replacing the value during input resets the caret.
  const initial = useRef(latex);
  useEffect(() => {
    const mf = new MathfieldElement();
    mf.setAttribute("aria-label", "수식 편집");
    mf.readOnly = locked;
    mf.value = initial.current;
    mf.addEventListener("input", () => callback.current(mf.value));
    mf.addEventListener("mount", () => mf.focus(), { once: true });
    container.current?.append(mf);
    return () => mf.remove();
  }, [locked]);
  return <div className="visual" ref={container} />;
}
