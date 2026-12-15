import katex from "katex";
import { useEffect, useRef, type ReactNode, useState } from "react";
import { X, ChevronDown, Search, Check } from "lucide-react";
import { commands, type Op } from "./model";

export function MathText({
  text,
  block = false,
}: {
  text: string;
  block?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      katex.render(text, ref.current, {
        displayMode: block,
        throwOnError: false,
        strict: "ignore",
        trust: false,
        maxSize: 10,
        maxExpand: 300,
      });
    } catch {
      ref.current.textContent = text;
    }
  }, [text, block]);
  return (
    <span
      className={"math" + (block ? " block" : "")}
      ref={ref}
      data-tex={text}
    />
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      closedby="any"
      onClose={close}
    >
      <section>
        <div className="bar">
          <h2>{title}</h2>
          <button type="button" aria-label="닫기" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Command({
  value,
  select,
  label,
}: {
  value: Op;
  select: (op: Op) => void;
  label?: string;
}) {
  const [open, set] = useState(false);
  const [q, search] = useState("");
  const [i, index] = useState(0);
  const options = (Object.keys(commands) as Op[]).filter((k) =>
    (commands[k] + "/" + k).includes(q.toLowerCase().trim()),
  );
  const root = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (open) root.current?.querySelector("input")?.focus();
  }, [open]);
  function choose(op: Op) {
    select(op);
    set(false);
  }
  return (
    <fieldset
      className="command"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
    >
      <button
        type="button"
        className={label ? "" : "outline"}
        aria-expanded={open}
        onClick={() => {
          set(!open);
          search("");
          index(0);
        }}
      >
        {label ?? commands[value]} <ChevronDown />
      </button>
      {open && (
        <div className="popover">
          <label>
            <Search />
            <input
              aria-label="연산 검색"
              placeholder="연산 검색 또는 /명령"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                index(0);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") set(false);
                if (e.key === "Enter" && options[i]) {
                  e.preventDefault();
                  e.stopPropagation();
                  choose(options[i]);
                }
                if (
                  ["ArrowDown", "ArrowUp"].includes(e.key) &&
                  options.length
                ) {
                  e.preventDefault();
                  const next =
                    (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
                    options.length;
                  index(next);
                  root.current
                    ?.querySelectorAll(".option")
                    [next]?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
          </label>
          {options.map((op, n) => (
            <button
              type="button"
              key={op}
              className={"option " + (n === i ? "selected" : "")}
              onMouseEnter={() => index(n)}
              onClick={() => choose(op)}
            >
              {commands[op]} <small>/{op}</small>
              {!label && op === value && <Check />}
            </button>
          ))}
          {!options.length && <p>일치하는 연산이 없습니다.</p>}
        </div>
      )}
    </fieldset>
  );
}
