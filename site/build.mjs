// Zero-extra-dependency static site builder for Gaonsem GitHub Pages manual.
// Uses TypeScript strip-types (Node 24) to load site/catalog.ts & src/model.ts,
// pre-renders all math with KaTeX, and bundles Pretendard + KaTeX assets into docs-dist/.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import {
  BASIC_CASES,
  COMMAND_REFS,
  ECONOMICS_CASES,
  ENGINEERING_CASES,
  MATH_CASES,
  REF_CATEGORIES,
} from "./catalog.ts";

const OUT = path.resolve("docs-dist");
const ASSETS = path.join(OUT, "assets");
const verified = JSON.parse(readFileSync("site/verified.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const modelSrc = readFileSync("src/model.ts", "utf8");
const engineMatch = modelSrc.match(/export const engine = "([^"]+)";/);
const ENGINE_LABEL = engineMatch ? engineMatch[1] : `가온셈 ${pkg.version}`;

// Extract option metadata per command directly from src/options.ts so docs never drift
function extractOptionsMeta() {
  const src = readFileSync("src/options.ts", "utf8");
  const fieldsMatch = src.match(
    /const fields: Record<string, Field\[\]> = \{([\s\S]*?)\n\};/,
  );
  if (!fieldsMatch) return {};
  const body = fieldsMatch[1];
  const meta = {};
  const keyRe = /^\s{2}([a-z]+): \[/gm;
  const starts = [];
  for (const m of body.matchAll(keyRe)) {
    starts.push({ key: m[1], idx: m.index });
  }
  for (let i = 0; i < starts.length; i++) {
    const { key, idx } = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1].idx : body.length;
    const chunk = body.slice(idx, end);
    const items = [];
    const seen = new Set();
    for (const fm of chunk.matchAll(
      /label:\s*"([^"]+)"[\s\S]{0,120}?initial:\s*"([^"]*)"(?:\s*,\s*choices:\s*\[([^\]]*)\])?/g,
    )) {
      const label = fm[1];
      const initial = fm[2];
      const choices = fm[3]
        ? [...fm[3].matchAll(/"([^"]+)"/g)].map((x) => x[1])
        : null;
      const sig = `${label}|${initial}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      items.push({ label, initial, choices });
    }
    if (items.length) meta[key] = items;
  }
  // Commands that share optimize options
  if (!meta.minimize) {
    meta.minimize = [
      { label: "최적화 방법", initial: "기호", choices: ["기호", "수치"] },
      { label: "시작점 · 열마다 한 점", initial: "[1;1]", choices: null },
      { label: "허용 오차", initial: "10^(-9)", choices: null },
      { label: "최대 반복", initial: "300", choices: null },
    ];
    meta.maximize = meta.minimize;
  }
  return meta;
}
const OPTIONS_META = extractOptionsMeta();

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function renderMath(tex, displayMode = false) {
  if (!tex) return "";
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
      maxSize: 10,
      maxExpand: 300,
    });
  } catch {
    return `<code>${esc(tex)}</code>`;
  }
}

// Render inline $...$ spans inside proof notes produced by engine
function renderProofText(text) {
  return String(text)
    .split(/(\$[^$]+\$)/g)
    .map((part) => {
      if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
        return renderMath(part.slice(1, -1), false);
      }
      return esc(part);
    })
    .join("");
}

const STATUS_META = {
  expression: { text: "식", cls: "st-info" },
  complete: { text: "완전한 해", cls: "st-ok" },
  optimal: { text: "최적", cls: "st-ok" },
  limit: { text: "한계값 · 미도달", cls: "st-warn" },
  partial: { text: "일부 해 · 완전성 미확인", cls: "st-warn" },
  unresolved: { text: "미해결", cls: "st-warn" },
  undefined: { text: "정의되지 않음", cls: "st-err" },
  inapplicable: { text: "조건 불충족", cls: "st-warn" },
  infeasible: { text: "실행 가능 해 없음", cls: "st-err" },
  unbounded: { text: "무한", cls: "st-warn" },
  undecided: { text: "미판정", cls: "st-warn" },
};

const ORIGIN_LABEL = {
  domain: "정의역",
  branch: "분기",
  assumption: "가정",
};

const SUPPORT_LABEL = {
  real: "실수",
  complex: "복소수",
  both: "실수·복소수",
};

function renderStep(step) {
  const isError = step.kind === "error";
  const res = step.result;
  const metaChips = (step.meta ?? [])
    .map((m) => `<span class="meta-chip">${esc(m)}</span>`)
    .join("");

  let outputHtml = "";
  if (isError) {
    outputHtml = `
      <div class="step-output is-error">
        <div class="out-head">
          <span class="status-badge st-err">입력 오류 진단</span>
          <span class="out-title">계산 시작 전 차단됨</span>
        </div>
        <p class="out-error-msg">${esc(step.errorMessage ?? "")}</p>
      </div>`;
  } else if (res) {
    const primaryStatus = res.rows[0]?.status ?? "expression";
    const badges = [];
    if (res.hasGraph) badges.push(`<span class="meta-chip">2D 그래프</span>`);
    if (res.hasPlane) badges.push(`<span class="meta-chip">위상도</span>`);
    if (res.hasField) badges.push(`<span class="meta-chip">등고선·곡면</span>`);
    if (res.hasChart) badges.push(`<span class="meta-chip">차트</span>`);
    if (res.hasHeat) badges.push(`<span class="meta-chip">시공간 열지도</span>`);

    const rowsHtml = res.rows
      .map((r) => {
        const st = STATUS_META[r.status] ?? { text: r.status, cls: "st-info" };
        const condsHtml = (r.conditions ?? [])
          .map(
            (c) =>
              `<span class="cond-chip"><span class="cond-origin">${esc(ORIGIN_LABEL[c.origin] ?? c.origin)}</span> ${renderMath(c.latex)}</span>`,
          )
          .join("");
        const approxHtml = r.approximate
          ? `<span class="out-decimal">≈ ${esc(r.approximate.decimal)} <small>(유효 ${r.approximate.digits}자리 · ${r.approximate.guaranteed ? "보장" : "정확도 미확인"})</small></span>`
          : "";
        const answerHtml = r.answer
          ? renderMath(r.answer, false)
          : `<span class="out-title">${esc(r.label || st.text)}</span>`;
        const showRowLabel =
          r.label && r.answer && r.label !== "정확한 값" && r.label !== "값"
            ? `<span class="meta-chip">${esc(r.label)}</span>`
            : "";
        const rowBadge =
          r.status !== primaryStatus || res.rows.length > 1
            ? `<span class="status-badge ${st.cls}">${esc(st.text)}</span>`
            : "";
        const detailsChips = (r.details ?? [])
          .map(
            (d) =>
              `<div class="out-detail-row"><span class="meta-chip">${esc(d.label)}</span> ${renderMath(d.latex, false)}</div>`,
          )
          .join("");
        return `
          <div class="out-row">
            <div class="out-answer">${answerHtml}${approxHtml}${detailsChips}</div>
            <div class="out-conds">${rowBadge}${showRowLabel}${condsHtml}</div>
          </div>`;
      })
      .join("");

    const proofItems = (res.proof ?? []).filter(Boolean);
    const hasReport = res.report && res.report.rows.length > 0;
    const detailsParts = [];
    if (proofItems.length) {
      detailsParts.push(
        `<ul class="proof-list">${proofItems.map((p) => `<li>${renderProofText(p)}</li>`).join("")}</ul>`,
      );
    }
    if (hasReport) {
      const ths = res.report.headers.map((h) => `<th>${esc(h)}</th>`).join("");
      const trs = res.report.rows
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join("")}</tr>`,
        )
        .join("");
      detailsParts.push(
        `<div class="table-wrap"><table class="report-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`,
      );
    }
    const detailsHtml = detailsParts.length
      ? `<details class="step-details"><summary>근거 · 상세 표 보기</summary>${detailsParts.join("")}</details>`
      : "";

    const stMain = STATUS_META[primaryStatus] ?? {
      text: primaryStatus,
      cls: "st-info",
    };
    const holesNote =
      res.holes?.length > 0
        ? `<span class="meta-chip">제외점 빈 원 ${res.holes.map(([x, y]) => `(${x}, ${y})`).join(", ")}</span>`
        : "";
    const breaksNote =
      res.breaks?.length > 0
        ? `<span class="meta-chip">불연속 분리 x=${res.breaks.join(", ")}</span>`
        : "";

    outputHtml = `
      <div class="step-output">
        <div class="out-head">
          <span class="status-badge ${stMain.cls}">${esc(stMain.text)}</span>
          <span class="out-title">${esc(res.title)}</span>
          ${badges.join("")}${holesNote}${breaksNote}
        </div>
        <div class="out-rows">${rowsHtml}</div>
        ${detailsHtml}
      </div>`;
  }

  const inputVisual = step.inputTex
    ? `<div class="input-math">${renderMath(step.inputTex)}</div>`
    : "";
  const rawHtml = step.source
    ? `<code class="input-raw">${esc(step.source)}</code>`
    : "";

  return `
    <div class="step-box">
      <div class="step-top">
        <div class="step-label-wrap">
          <span class="op-pill">/${esc(step.op)}</span>
          ${step.label ? `<span class="step-label">${esc(step.label)}</span>` : `<span class="step-label">${esc(step.opLabel)}</span>`}
        </div>
        ${step.source ? `<button type="button" class="copy-btn" data-copy="${esc(step.source)}">입력 복사</button>` : ""}
      </div>
      <div class="step-input">
        <div class="input-row">${inputVisual}${rawHtml}</div>
        ${metaChips ? `<div class="meta-chips">${metaChips}</div>` : ""}
        ${step.note ? `<p class="step-note">${esc(step.note)}</p>` : ""}
      </div>
      ${outputHtml}
    </div>`;
}

function renderCaseCard(cs, extraAttrs = "") {
  const steps = verified.cases[cs.id] ?? [];
  const tagsHtml = cs.tags
    .map(
      (t) =>
        `<span class="tag${t.startsWith("/") ? " op" : ""}">${esc(t)}</span>`,
    )
    .join("");
  return `
    <article class="case-card" id="${esc(cs.id)}" ${extraAttrs}>
      <div class="case-head">
        <h4>${esc(cs.title)}</h4>
        <div class="tags">${tagsHtml}</div>
      </div>
      <p class="case-summary">${esc(cs.summary)}</p>
      <div class="steps">${steps.map(renderStep).join("")}</div>
      <div class="takeaway"><strong>포인트:</strong> ${esc(cs.takeaway)}</div>
    </article>`;
}

function renderRefCard(ref) {
  const entry = verified.commands[ref.op].verified;
  const opts = OPTIONS_META[ref.op] ?? [];
  const searchHay = [
    "/" + ref.op,
    ref.op,
    entry.opLabel,
    ref.category,
    ref.summary,
    ref.inputs,
    ref.caveat,
    ...opts.map((o) => o.label),
  ]
    .join(" ")
    .toLowerCase();

  const optsHtml = opts.length
    ? `<details class="ref-options">
         <summary>세부 옵션 ${opts.length}개 보기</summary>
         <table class="opt-table">
           <thead><tr><th>옵션</th><th>기본값</th><th>선택지</th></tr></thead>
           <tbody>
             ${opts
               .map(
                 (o) =>
                   `<tr><td>${esc(o.label)}</td><td><code>${esc(o.initial || "(비움)")}</code></td><td>${o.choices ? o.choices.map((c) => esc(c)).join(" · ") : "직접 입력"}</td></tr>`,
               )
               .join("")}
           </tbody>
         </table>
       </details>`
    : "";

  return `
    <article class="ref-card" id="cmd-${esc(ref.op)}" data-ref-card data-category="${esc(ref.category)}" data-search="${esc(searchHay)}">
      <div class="ref-head">
        <div class="ref-title">
          <span class="ref-cmd">/${esc(ref.op)}</span>
          <span class="ref-name">${esc(entry.opLabel)}</span>
        </div>
        <div class="ref-badges">
          <span class="tag">${esc(ref.category)}</span>
          <span class="tag">${esc(SUPPORT_LABEL[ref.support])}</span>
        </div>
      </div>
      <p class="ref-desc">${esc(ref.summary)}</p>
      <div class="ref-meta">
        <div class="ref-meta-item"><strong>필요 입력</strong>${esc(ref.inputs)}</div>
        <div class="ref-meta-item"><strong>주의 · 지원 범위</strong>${esc(ref.caveat)}</div>
      </div>
      ${optsHtml}
      ${renderStep({ ...entry, label: "검증된 실행 예제" })}
    </article>`;
}

// Compute verified stats
const totalCaseSteps = [
  ...BASIC_CASES,
  ...MATH_CASES,
  ...ENGINEERING_CASES,
  ...ECONOMICS_CASES,
].reduce((acc, c) => acc + c.steps.length, 0);
const totalCommands = COMMAND_REFS.length;
const totalChecks = totalCaseSteps + totalCommands;

// Prepare sidebar links
const advDomains = [
  {
    key: "math",
    id: "adv-math",
    title: "고급 수학",
    subtitle: "대수 · 해석 · 특수함수 · 행렬 미분",
    cases: MATH_CASES,
  },
  {
    key: "engineering",
    id: "adv-engineering",
    title: "공학 · 물리 · 제어",
    subtitle: "ODE/IVP · 위상도 · 라플라스 · 푸리에 · 제어 · 열방정식",
    cases: ENGINEERING_CASES,
  },
  {
    key: "economics",
    id: "adv-economics",
    title: "경제학 · 계량 · 통계 · 최적화",
    subtitle: "효용극대화 · 탄력성 · 벨만 · 릿지 · OLS/HC1 · MLE · 로지스틱",
    cases: ECONOMICS_CASES,
  },
];

const advSectionsHtml = advDomains
  .map((d) => {
    const cards = d.cases
      .map((cs) => {
        const hay = [cs.title, cs.summary, ...cs.tags, cs.takeaway]
          .join(" ")
          .toLowerCase();
        return renderCaseCard(
          cs,
          `data-adv-card data-domain="${d.key}" data-search="${esc(hay)}"`,
        );
      })
      .join("");
    return `
      <div data-adv-group id="${d.id}">
        <div class="sub-header">
          <h3>${esc(d.title)}</h3>
          <span>${esc(d.subtitle)} · ${d.cases.length}개</span>
        </div>
        ${cards}
      </div>`;
  })
  .join("");

const refChipsHtml = [
  `<button type="button" class="filter-chip active" data-ref-filter="all">전체 (${totalCommands})</button>`,
  ...REF_CATEGORIES.map((cat) => {
    const count = COMMAND_REFS.filter((r) => r.category === cat).length;
    return `<button type="button" class="filter-chip" data-ref-filter="${esc(cat)}">${esc(cat)} (${count})</button>`;
  }),
].join("");

const brandLogo = `<svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
  <rect width="32" height="32" rx="9" fill="#3157d7"/>
  <path d="M9 21.5L13.5 10.5L18.5 18L23 10.5" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="23" cy="21" r="2.2" fill="#89a8ff"/>
</svg>`;

const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="가온셈(Gaonsem) 신규 사용자 설명서 — 기초 기능 시연, 고급 수학·공학·경제학 사례, 전체 ${totalCommands}개 명령어 레퍼런스." />
  <meta name="theme-color" content="#3157d7" />
  <title>가온셈 설명서 · 기초 시연 · 고급 사례 · 명령어 레퍼런스</title>
  <link rel="stylesheet" href="assets/pretendard/pretendardvariable.css" />
  <link rel="stylesheet" href="assets/katex/katex.min.css" />
  <link rel="stylesheet" href="assets/style.css" />
</head>
<body>
  <header class="topbar">
    <div class="brand-wrap">
      <button type="button" id="menu-btn" class="menu-btn" aria-label="목차 열기" aria-expanded="false">목차</button>
      <a class="brand" href="#top">
        ${brandLogo}
        <span>가온셈 설명서</span>
        <span class="brand-badge">v${esc(pkg.version)}</span>
      </a>
    </div>
    <nav class="topnav" aria-label="주요 섹션">
      <a href="#basics">기초 시연</a>
      <a href="#advanced">고급 사례</a>
      <a href="#reference">명령어 ${totalCommands}개</a>
      <a class="gh-link" href="https://github.com/SaehwanPark/gaonsem" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
    </nav>
  </header>

  <div class="scrim" id="scrim"></div>

  <div class="shell" id="top">
    <aside class="sidebar" id="sidebar" aria-label="문서 목차">
      <div class="side-group">
        <div class="side-heading">시작하기</div>
        <ul class="side-list">
          <li><a href="#top">소개와 로컬 실행</a></li>
        </ul>
      </div>
      <div class="side-group">
        <div class="side-heading">1부 · 기초 기능 시연 <span>${BASIC_CASES.length}</span></div>
        <ul class="side-list">
          ${BASIC_CASES.map((cs) => `<li><a href="#${esc(cs.id)}">${esc(cs.title)}</a></li>`).join("")}
        </ul>
      </div>
      <div class="side-group">
        <div class="side-heading">2부 · 고급 사례 <span>${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length}</span></div>
        <ul class="side-list">
          <li><a href="#adv-math">수학 (${MATH_CASES.length})</a></li>
          <li><a href="#adv-engineering">공학 · 물리 · 제어 (${ENGINEERING_CASES.length})</a></li>
          <li><a href="#adv-economics">경제학 · 계량 · 통계 · 최적화 (${ECONOMICS_CASES.length})</a></li>
        </ul>
      </div>
      <div class="side-group">
        <div class="side-heading">3부 · 명령어 레퍼런스 <span>${totalCommands}</span></div>
        <ul class="side-list">
          <li><a href="#reference">전체 검색 · 필터</a></li>
          ${REF_CATEGORIES.map((cat) => {
            const first = COMMAND_REFS.find((r) => r.category === cat);
            const cnt = COMMAND_REFS.filter((r) => r.category === cat).length;
            return first
              ? `<li><a href="#cmd-${esc(first.op)}">${esc(cat)} (${cnt})</a></li>`
              : "";
          }).join("")}
        </ul>
      </div>
      <div class="side-footer">
        <strong>엔진 검증 완료</strong><br />
        ${esc(ENGINE_LABEL)}<br />
        모든 예제와 출력(${totalChecks}개 실행)은 실제 파서와 계산 엔진으로 검증되었습니다.
      </div>
    </aside>

    <main class="content">
      <section class="hero">
        <div class="hero-pills">
          <span class="pill verified">✓ 실제 엔진 검증 ${totalChecks}건</span>
          <span class="pill">${esc(ENGINE_LABEL)}</span>
          <span class="pill">브라우저 로컬 실행</span>
        </div>
        <h1>가온셈 신규 사용자 설명서</h1>
        <p class="hero-lead">
          가온셈은 브라우저에서 LaTeX 수식을 입력하고, <strong>정확한 해와 성립 조건</strong>을 확인하며,
          그래프·자료·설명을 한 문서로 관리하는 오픈소스 기호연산 작업 문서입니다.
          이 설명서의 모든 입출력은 실제 파서와 엔진에서 직접 실행해 검증했습니다.
        </p>
        <div class="quickstart">
          <code>pnpm install --frozen-lockfile &amp;&amp; pnpm run dev</code>
          <button type="button" data-copy="pnpm install --frozen-lockfile && pnpm run dev">명령 복사</button>
        </div>
        <div class="jump-grid">
          <a class="jump-card" href="#basics">
            <span class="jump-num">PART 1 · ${BASIC_CASES.length}개 단계</span>
            <strong>처음 사용자를 위한 기초 시연</strong>
            <small>정확한 산술, 약분과 제외점, 조건별 풀이, 그래프, 오류 진단과 저장 흐름을 따라 해 보세요.</small>
          </a>
          <a class="jump-card" href="#advanced">
            <span class="jump-num">PART 2 · ${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length}개 심화</span>
            <strong>고급 수학 · 공학 · 경제학 사례</strong>
            <small>한정사 제거, 행렬 미분, 감쇠진동·제어·열방정식, 효용극대화·벨만·릿지·로지스틱까지 다룹니다.</small>
          </a>
          <a class="jump-card" href="#reference">
            <span class="jump-num">PART 3 · ${totalCommands}개 전체</span>
            <strong>명령어 레퍼런스</strong>
            <small>모든 /명령의 필수 입력, 세부 옵션, 지원 범위, 주의사항과 검증된 실행 예제를 검색합니다.</small>
          </a>
        </div>
      </section>

      <section class="principles" aria-label="핵심 동작 원칙">
        <div class="principle">
          <strong>정확식 우선</strong>
          <p>정수와 유리수는 반올림 없이 계산합니다. 근삿값은 /numeric으로 별도 요청합니다.</p>
        </div>
        <div class="principle">
          <strong>조건과 정의역 보존</strong>
          <p>약분 전 분모 조건과 가정을 분기마다 유지하고, 후속 대입 시 다시 검사합니다.</p>
        </div>
        <div class="principle">
          <strong>결론 상태 구분</strong>
          <p>완전한 해, 일부 해(미확인), 해 없음, 미해결, 입력 오류를 명확히 구별합니다.</p>
        </div>
        <div class="principle">
          <strong>실행 한도</strong>
          <p>요청당 45초, 문서당 최대 200셀 · 5 MiB. 외부 서버로 원문이나 자료를 보내지 않습니다.</p>
        </div>
      </section>

      <section id="basics">
        <div class="part-header">
          <span class="part-eyebrow">PART 1</span>
          <h2>처음 사용자를 위한 기초 기능 시연</h2>
          <p>Shift+Enter로 셀을 실행하고 연산 버튼에서 한국어나 <code>/명령</code>으로 검색합니다. 위에서 아래로 순서대로 따라 하면 가온셈의 핵심 규칙을 익힐 수 있습니다.</p>
        </div>
        ${BASIC_CASES.map((cs) => renderCaseCard(cs)).join("")}
      </section>

      <section id="advanced">
        <div class="part-header">
          <span class="part-eyebrow">PART 2</span>
          <h2>고급 수학 · 공학 · 경제학 사례</h2>
          <p>연구·수업·설계에서 바로 응용할 수 있는 심화 시나리오 ${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length}개입니다. 분야 필터나 검색어로 원하는 사례를 빠르게 찾으세요.</p>
        </div>
        <div class="filter-bar">
          <div class="search-row">
            <input id="adv-search" class="search-input" type="search" placeholder="사례 검색 (예: 로지스틱, 릿지, 라플라스, 한정사, 벨만, SVD...)" aria-label="고급 사례 검색" />
            <span id="adv-count" class="filter-count">${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length} / ${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length} 사례</span>
          </div>
          <div class="chip-row">
            <button type="button" class="filter-chip active" data-adv-filter="all">전체 (${MATH_CASES.length + ENGINEERING_CASES.length + ECONOMICS_CASES.length})</button>
            <button type="button" class="filter-chip" data-adv-filter="math">수학 (${MATH_CASES.length})</button>
            <button type="button" class="filter-chip" data-adv-filter="engineering">공학 · 물리 · 제어 (${ENGINEERING_CASES.length})</button>
            <button type="button" class="filter-chip" data-adv-filter="economics">경제학 · 계량 · 통계 · 최적화 (${ECONOMICS_CASES.length})</button>
          </div>
        </div>
        ${advSectionsHtml}
        <div id="adv-empty" class="empty-state" hidden>조건에 맞는 고급 사례가 없습니다. 검색어를 지우거나 분야 필터를 '전체'로 바꿔 보세요.</div>
      </section>

      <section id="reference">
        <div class="part-header">
          <span class="part-eyebrow">PART 3</span>
          <h2>명령어 레퍼런스 (${totalCommands}개)</h2>
          <p>가온셈 <code>src/model.ts</code>에 등록된 모든 명령어와 <code>src/options.ts</code>의 세부 옵션을 빠짐없이 수록했습니다. 각 카드의 예제는 복사해 앱에 바로 붙여 넣을 수 있습니다.</p>
        </div>
        <div class="filter-bar">
          <div class="search-row">
            <input id="ref-search" class="search-input" type="search" placeholder="명령어 검색 (예: /solve, 미분, 극한, 회귀, 보드, laplace...)" aria-label="명령어 검색" />
            <span id="ref-count" class="filter-count">${totalCommands} / ${totalCommands} 명령</span>
          </div>
          <div class="chip-row">${refChipsHtml}</div>
        </div>
        <div class="ref-grid">
          ${COMMAND_REFS.map(renderRefCard).join("")}
        </div>
        <div id="ref-empty" class="empty-state" hidden>조건에 맞는 명령어가 없습니다. 다른 한국어 이름이나 영문 명령어를 입력해 보세요.</div>
      </section>

      <footer class="site-footer">
        <span>가온셈 (Gaonsem) · ${esc(ENGINE_LABEL)}</span>
        <span>
          <a href="https://github.com/SaehwanPark/gaonsem" target="_blank" rel="noopener noreferrer">저장소</a> ·
          <a href="https://github.com/SaehwanPark/gaonsem/blob/main/docs/specification.md" target="_blank" rel="noopener noreferrer">기능 명세</a> ·
          <a href="https://github.com/SaehwanPark/gaonsem/blob/main/docs/examples.md" target="_blank" rel="noopener noreferrer">샘플 입출력</a> ·
          <a href="https://github.com/SaehwanPark/gaonsem/blob/main/docs/architecture.md" target="_blank" rel="noopener noreferrer">기술 설계</a>
        </span>
      </footer>
    </main>
  </div>

  <script src="assets/client.js" defer></script>
</body>
</html>
`;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(path.join(ASSETS, "katex"), { recursive: true });
mkdirSync(path.join(ASSETS, "pretendard"), { recursive: true });

// Copy KaTeX CSS & fonts
cpSync("node_modules/katex/dist/katex.min.css", path.join(ASSETS, "katex/katex.min.css"));
cpSync("node_modules/katex/dist/fonts", path.join(ASSETS, "katex/fonts"), { recursive: true });

// Copy Pretendard Variable CSS & font files referenced by it
const pretCss = readFileSync("node_modules/pretendard/dist/web/variable/pretendardvariable.css", "utf8");
writeFileSync(path.join(ASSETS, "pretendard/pretendardvariable.css"), pretCss);
const woffDir = "node_modules/pretendard/dist/web/variable/woff2";
cpSync(woffDir, path.join(ASSETS, "pretendard/woff2"), { recursive: true });

// Copy styles, JS, and write .nojekyll + index.html
cpSync("site/template.css", path.join(ASSETS, "style.css"));
cpSync("site/client.js", path.join(ASSETS, "client.js"));
writeFileSync(path.join(OUT, ".nojekyll"), "");
writeFileSync(path.join(OUT, "index.html"), html, "utf8");

console.log(
  `Built docs-dist/index.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KiB) · ${totalChecks} verified examples · ${totalCommands} commands`,
);
