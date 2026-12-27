import katex from "katex";
import { useEffect, useRef, type ReactNode, useState } from "react";
import { X, ChevronDown, ChevronRight, Search, Check } from "lucide-react";
import { commands, type Op } from "./model";
import {
  commandCatalog,
  featuredCommands,
  groupCommandsByCategory,
  searchCommands,
  type CommandCategory,
} from "./commandCatalog";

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
const nonFeaturedOps = (Object.keys(commands) as Op[]).filter(
  (op) => !commandCatalog[op].featured,
);
const extraGroups = groupCommandsByCategory(nonFeaturedOps);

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
  const [openUp, setOpenUp] = useState(false);
  const [q, search] = useState("");
  const [i, index] = useState(0);
  const [expanded, setExpanded] = useState<CommandCategory | null>(null);
  const trimmed = q.trim();
  const options = trimmed ? searchCommands(trimmed) : [];
  const visibleOps: Op[] = trimmed
    ? options
    : [
        ...featuredCommands,
        ...(expanded
          ? (extraGroups.find((g) => g.category === expanded)?.ops ?? [])
          : []),
      ];
  const root = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (open) root.current?.querySelector("input")?.focus();
  }, [open]);
  function choose(op: Op) {
    select(op);
    set(false);
  }
  function renderOption(op: Op) {
    const pos = visibleOps.indexOf(op);
    return (
      <button
        type="button"
        key={op}
        className={"option " + (pos === i ? "selected" : "")}
        onMouseEnter={() => {
          if (pos >= 0) index(pos);
        }}
        onClick={() => choose(op)}
      >
        <span className="option-title">
          {commands[op]}
          <small>/{op}</small>
          {!label && op === value && <Check />}
        </span>
        <span className="option-example">{commandCatalog[op].example}</span>
      </button>
    );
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
        onClick={(e) => {
          if (!open) {
            const rect = e.currentTarget.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            setOpenUp(spaceBelow < 360 && rect.top > spaceBelow);
            search("");
            index(0);
            const activeCategory = commandCatalog[value].featured
              ? null
              : commandCatalog[value].category;
            setExpanded(label ? null : activeCategory);
          }
          set(!open);
        }}
      >
        {label ?? commands[value]} <ChevronDown />
      </button>
      {open && (
        <div className={"popover" + (openUp ? " up" : "")}>
          <label>
            <Search />
            <input
              aria-label="연산 검색"
              placeholder="무엇을 할까요? 예) 인수분해, 기울기, /solve"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                index(0);
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape") set(false);
                if (e.key === "Enter" && visibleOps[i]) {
                  e.preventDefault();
                  e.stopPropagation();
                  choose(visibleOps[i]);
                }
                if (
                  ["ArrowDown", "ArrowUp"].includes(e.key) &&
                  visibleOps.length
                ) {
                  e.preventDefault();
                  const next =
                    (i + (e.key === "ArrowDown" ? 1 : -1) + visibleOps.length) %
                    visibleOps.length;
                  index(next);
                  root.current
                    ?.querySelectorAll(".option")
                    [next]?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
          </label>
          {trimmed ? (
            <>
              {options.map((op) => renderOption(op))}
              {!options.length && (
                <p className="popover-section">일치하는 연산이 없습니다.</p>
              )}
            </>
          ) : (
            <>
              <div className="popover-section">자주 쓰는 연산</div>
              {featuredCommands.map((op) => renderOption(op))}
              <div className="popover-section">분야별 연산</div>
              {extraGroups.map((group) => {
                const isOpen = expanded === group.category;
                return (
                  <div key={group.category}>
                    <button
                      type="button"
                      className="popover-group"
                      aria-expanded={isOpen}
                      onClick={() => {
                        setExpanded(isOpen ? null : group.category);
                        index(0);
                      }}
                    >
                      {isOpen ? <ChevronDown /> : <ChevronRight />}
                      {group.label}
                      <small>{group.ops.length}</small>
                    </button>
                    {isOpen && group.ops.map((op) => renderOption(op))}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </fieldset>
  );
}
