import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  BookOpen,
  ChevronRight,
  Download,
  FilePlus2,
  FolderOpen,
  PanelLeft,
  Plus,
  Save,
  Text,
  SquareFunction,
  HardDrive,
  ArrowUpRight,
  FileText,
} from "lucide-react";
import "pretendard/dist/web/variable/pretendardvariable.css";
import "katex/dist/katex.min.css";
import "./style.css";
import { Notebook } from "./notebook";
import { NotebookCell } from "./Cell";
import {
  byteLimit,
  type Cell,
  cellLimit,
  cell,
  commands,
  documentFile,
  linked,
  loadDocument,
} from "./model";
import { CopyDialog, download, ExportDialog, type Selection } from "./export";
import {
  examples,
  lessons,
  openLesson,
  sample,
  type Example,
} from "./examples";
import { MathText, Modal } from "./shared";
import { tex } from "./parser";
import { expressions } from "./model";

const book = new Notebook();
const ordinal = (n: number) => String(n + 1).padStart(2, "0");
function ExampleButton({ e, add }: { e: Example; add: () => void }) {
  let latex = "";
  try {
    latex = expressions(sample(e))
      .map((x) => tex(x))
      .join(",\\quad ");
  } catch {
    /* Deliberately incomplete example. */
  }
  return (
    <button type="button" className="example" onClick={add}>
      <span>
        {e.title}
        <ArrowUpRight />
      </span>
      {latex ? <MathText text={latex} block /> : <code>{e.source}</code>}
      <small>{e.description}</small>
    </button>
  );
}
function App() {
  const { doc, runs, saved, dirty, batch } = useSyncExternalStore(
    book.subscribe,
    book.read,
  );
  const file = useRef<HTMLInputElement>(null);
  const [menu, showMenu] = useState(innerWidth >= 940);
  useEffect(() => {
    const wide = matchMedia("(min-width:940px)");
    const resize = () => showMenu(wide.matches);
    wide.addEventListener("change", resize);
    return () => wide.removeEventListener("change", resize);
  }, []);
  const [modal, setModal] = useState<"examples" | "export" | Selection>();
  const [alert, announce] = useState("");
  const close = () => setModal(undefined);
  const confirmReplace = () =>
    !dirty || confirm("저장하지 않은 변경이 있습니다. 현재 문서를 닫을까요?");
  useEffect(() => {
    document.querySelector<HTMLTextAreaElement>(".source")?.focus();
  }, []);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function save() {
    const raw = JSON.stringify(doc);
    try {
      loadDocument(raw);
      download((doc.name || "가온셈") + ".gaonsem.json", raw);
      book.markSaved();
      announce("문서를 저장했습니다.");
    } catch (e) {
      announce("저장할 수 없습니다. " + (e instanceof Error ? e.message : ""));
    }
  }
  async function open(f?: File) {
    if (!f) return;
    try {
      if (f.size > byteLimit) throw Error("문서는 5 MB까지 열 수 있습니다.");
      const parsed = loadDocument(await f.text());
      if (confirmReplace()) {
        book.load(parsed);
        announce("저장 당시의 결과를 불러왔습니다.");
      }
    } catch (e) {
      announce(
        "열기 실패 · " +
          (e instanceof SyntaxError
            ? "JSON 형식을 확인하세요."
            : e instanceof Error
              ? e.message
              : "파일을 확인하세요."),
      );
    }
  }
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => announce(""), 4200);
    return () => clearTimeout(timer);
  }, [alert]);
  function add(c: Cell, after?: string) {
    if (!book.add(c, after))
      announce(
        `셀을 ${cellLimit}개까지 추가할 수 있습니다. 이 문서를 저장한 뒤 새 문서에서 이어 가세요.`,
      );
  }
  function choose(e: Example) {
    close();
    add(sample(e));
  }
  const computing = [...runs.values()].some((r) =>
    ["running", "queued", "progress"].includes(r.state),
  );
  const empty =
    doc.cells.length === 1 &&
    !doc.cells[0].source &&
    doc.cells[0].kind === "math";
  return (
    <>
      <header>
        <div className="brand">
          <button
            type="button"
            aria-label="문서 목차"
            onClick={() => showMenu(!menu)}
          >
            <PanelLeft />
          </button>
          <svg viewBox="0 0 36 36" aria-hidden>
            <rect width="36" height="36" rx="11" fill="#345ade" />
            <path
              d="M7 22Q11 22 15 14T25 11M11 27Q17 27 21 19T30 16"
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="10" cy="11" r="2.3" fill="#bffbda" />
          </svg>
          가온셈
        </div>
        <div className="line file">
          <button
            type="button"
            onClick={() => {
              if (confirmReplace()) book.load(documentFile());
            }}
            aria-label="새 문서"
          >
            <FilePlus2 />
            <span>새 문서</span>
          </button>
          <button
            type="button"
            onClick={() => file.current?.click()}
            aria-label="열기"
          >
            <FolderOpen />
            <span>열기</span>
          </button>
          <input
            type="file"
            hidden
            ref={file}
            accept=".json"
            onChange={(e) => {
              void open(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button type="button" onClick={save} aria-label="저장">
            <Save />
            <span>저장</span>
          </button>
          <button
            type="button"
            className="outline"
            aria-label="내보내기"
            onClick={() => setModal("export")}
          >
            <Download />
            <span>내보내기</span>
          </button>
        </div>
      </header>
      <div className={"layout" + (menu ? " sidebar" : "")}>
        {menu && (
          <>
            <button
              type="button"
              className="scrim"
              aria-label="목차 닫기"
              onClick={() => showMenu(false)}
            />
            <aside>
              <div className="side-title">
                <FileText />
                문서 목차 <small>{doc.cells.length}</small>
              </div>
              <nav>
                {doc.cells.map((c, i) => (
                  <a
                    key={c.id}
                    href={"#" + c.id}
                    onClick={() => {
                      if (innerWidth < 940) showMenu(false);
                    }}
                  >
                    <span>{ordinal(i)}</span>
                    <div>
                      {c.kind === "text"
                        ? c.source || "설명"
                        : c.settings.op === "data" &&
                            c.settings.options.dataName?.trim()
                          ? c.settings.options.dataName.trim()
                          : commands[c.settings.op]}
                    </div>
                    {c.snapshot && (
                      <i className={c.snapshot.stale ? "outdated" : ""} />
                    )}
                  </a>
                ))}
              </nav>
              <button
                type="button"
                className="library"
                onClick={() => {
                  setModal("examples");
                  if (innerWidth < 940) showMenu(false);
                }}
              >
                <BookOpen />
                예제 모음
                <ChevronRight />
              </button>
              <div className="local">
                <HardDrive />
                브라우저에서 계산
                <br />
                파일은 내 기기에 저장
              </div>
            </aside>
          </>
        )}
        <main>
          <div className="document-title">
            <input
              value={doc.name}
              aria-label="문서 이름"
              placeholder="문서 이름"
              onChange={(e) => book.rename(e.target.value)}
            />
            {dirty && <small>저장 전</small>}
          </div>
          {!empty && (
            <div className="line recalculate">
              {batch?.state === "running" ? (
                <button
                  type="button"
                  className="cancel"
                  onClick={() => book.stopBatch()}
                >
                  일괄 취소
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={computing}
                    onClick={() => book.recalculate(true)}
                  >
                    변경된 셀 재계산
                  </button>
                  <button
                    type="button"
                    disabled={computing}
                    onClick={() => book.recalculate(false)}
                  >
                    전체 재계산
                  </button>
                </>
              )}
              {batch && (
                <span role="status" className="batch-status">
                  {batch.state === "done"
                    ? "일괄 완료"
                    : batch.state === "cancelled"
                      ? "일괄 취소됨"
                      : "계산 중"}{" "}
                  {batch.count}/{batch.order.length}
                  {batch.failed.length > 0 && " · 실패 " + batch.failed.length}
                  {batch.blocked.length > 0 &&
                    " · 보류 " + batch.blocked.length}
                  {[...batch.failed, ...batch.blocked].map((id) => (
                    <a key={id} href={"#" + id}>
                      {" "}
                      {ordinal(doc.cells.findIndex((c) => c.id === id))}번 확인
                    </a>
                  ))}
                </span>
              )}
            </div>
          )}
          {doc.cells.map((c, i) => {
            const p = doc.cells.findIndex((x) => x.id === c.ref?.cell);
            return (
              <NotebookCell
                doc={doc}
                key={c.id}
                c={c}
                preview={(cell, apply) => book.preview(cell, apply)}
                number={ordinal(i)}
                status={runs.get(c.id)}
                saved={!!c.snapshot && saved.has(c.snapshot.id)}
                blocked={!linked(doc, c)}
                parent={p >= 0 ? ordinal(p) : undefined}
                upstream={doc.cells[p]}
                edit={(patch, run) => book.edit(c, patch, run)}
                run={() => book.run(c.id)}
                cancel={() => book.cancel(c.id)}
                remove={() => {
                  if (
                    !c.source ||
                    confirm(
                      "셀을 삭제할까요? 연결된 후속 셀은 출처가 필요합니다.",
                    )
                  )
                    book.remove(c);
                }}
                add={(n) => add(n, c.id)}
                copy={setModal}
              />
            );
          })}
          <div className="add">
            <button type="button" onClick={() => add(cell())}>
              <Plus />
              <SquareFunction />
              계산
            </button>
            <button type="button" onClick={() => add(cell("", {}, "text"))}>
              <Plus />
              <Text />
              설명
            </button>
          </div>
          {empty && (
            <section className="getting-started">
              <div className="bar">
                <h2>예제로 시작하기</h2>
                <button type="button" onClick={() => setModal("examples")}>
                  모든 예제 <ChevronRight />
                </button>
              </div>
              <div className="cards">
                {[examples[0], examples[9], examples[6]].map((e) => (
                  <ExampleButton key={e.title} e={e} add={() => choose(e)} />
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
      {modal === "examples" ? (
        <Modal title="예제 모음" close={close}>
          <h3>과목별 문서</h3>
          <p>
            저장된 결과와 함께 새 문서를 엽니다. 입력을 바꾸고 일괄 재계산해
            보세요.
          </p>
          <div className="cards lessons">
            {lessons.map((lesson) => (
              <button
                key={lesson.key}
                type="button"
                className="example"
                onClick={() => {
                  if (!confirmReplace()) return;
                  const next = openLesson(lesson.key);
                  close();
                  book.load(next);
                  announce("저장된 예제 결과를 불러왔습니다.");
                  requestAnimationFrame(() =>
                    window.scrollTo({ top: 0, behavior: "instant" }),
                  );
                }}
              >
                <span>
                  {lesson.title}
                  <BookOpen />
                </span>
                <small>{lesson.description}</small>
              </button>
            ))}
          </div>
          <h3>계산 셀</h3>
          <p>예제를 선택하면 현재 문서에 계산 셀을 추가합니다.</p>
          <div className="cards">
            {examples.map((e) => (
              <ExampleButton key={e.title} e={e} add={() => choose(e)} />
            ))}
          </div>
        </Modal>
      ) : modal === "export" ? (
        <ExportDialog doc={doc} close={close} />
      ) : modal ? (
        <CopyDialog selection={modal} close={close} />
      ) : null}
      {alert && (
        <div role="alert" className="toast">
          {alert}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
