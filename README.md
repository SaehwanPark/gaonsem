# 가온셈 · Gaonsem

[![CI](https://github.com/SaehwanPark/gaonsem/actions/workflows/check.yml/badge.svg)](https://github.com/SaehwanPark/gaonsem/actions/workflows/check.yml)
[![설명서](https://img.shields.io/badge/Docs-GitHub%20Pages-3157d7?style=flat&logo=githubpages&logoColor=white)](https://saehwanpark.github.io/gaonsem/)
![Version](https://img.shields.io/badge/version-0.58.0-192340?style=flat)

![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?style=flat&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?style=flat&logo=react&logoColor=192340)
![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?style=flat&logo=vite&logoColor=white)
![Pyodide](https://img.shields.io/badge/Pyodide-0.29.3-3776AB?style=flat&logo=python&logoColor=white)
![SymPy](https://img.shields.io/badge/SymPy-1.13.3-3B5526?style=flat&logo=sympy&logoColor=white)
![mpmath](https://img.shields.io/badge/mpmath-1.3.0-4B6B94?style=flat)
![KaTeX](https://img.shields.io/badge/KaTeX-0.19.1-3298DC?style=flat&logo=latex&logoColor=white)
![MathLive](https://img.shields.io/badge/MathLive-0.111.4-2C479B?style=flat)
![Zod](https://img.shields.io/badge/Zod-4.6-3E67B1?style=flat&logo=zod&logoColor=white)

가온셈은 브라우저에서 수식을 쓰고, 정확한 해와 그 해가 성립하는 조건을 확인하고, 결과를 그래프로 탐색하는 오픈소스 기호연산 프로젝트입니다. WolframAlpha, Mathematica, Maple에서 영감을 받았습니다.

수식 편집기와 LaTeX 원문을 오가며 식을 입력합니다. 관측 자료와 모델을 비교한 표, 그래프와 설명을 한 문서에 저장할 수 있습니다. 계산 원문이나 자료를 외부 서버에 보내지 않습니다.

[신규 사용자 설명서(GitHub Pages)](https://saehwanpark.github.io/gaonsem/) 에서 기초 기능 시연, 고급 수학·공학·경제학 사례, 전체 57개 명령어 레퍼런스를 검증된 입출력과 함께 볼 수 있습니다.

## 실행

Node.js 24 이상과 pnpm을 사용합니다.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

출력된 로컬 주소를 엽니다. 첫 준비 때 jsDelivr에서 Pyodide용 SymPy와 mpmath 휠을 받아 잠금 파일의 SHA-256과 대조합니다. 이후 계산은 로컬 워커에서 실행합니다. 정적 호스팅용으로는 `pnpm run build` 후 `dist/` 전체를 HTTP로 제공하세요. `pnpm run preview`로 빌드 결과를 볼 수 있습니다.

- **예제 모음**에서 과목별 문서를 열거나 계산 셀을 추가합니다. 빈 문서에서는 **모든 예제**를 누르거나 직접 수식을 입력합니다. 연산 버튼에는 자주 쓰는 연산 10개와 전/후 예시가 먼저 보이며 분야별 목록이나 한국어·동의어·`/solve` 검색으로 전체 57개 연산을 찾을 수 있습니다. 입력 형태에 맞는 추천 연산 칩이 바로 표시되며 Shift+Enter로 실행합니다. 연립식은 한 줄에 하나씩 적습니다.
- **가정**에는 `x>0, a!=0, n∈ℤ`처럼 쉼표로 구분해 적습니다. 대입은 `a=3, b=1`처럼 한 번에 적용합니다. 그래프의 관측점은 한 줄에 한 점씩 두 열로 붙여 넣습니다. 여러 열을 담은 CSV나 탭 구분 자료는 `/data`에서 미리 보고 분석에 쓸 열을 고릅니다.
- **저장**은 `.gaonsem.json` 파일을 다운로드합니다. 열면 저장 당시 결과만 보이며 자동 실행하지 않습니다. 원문이나 가정을 바꾸면 영향을 받는 셀에 **재계산 필요**가 표시됩니다. 일괄 재계산 중 문제가 생기면 실패한 셀과 보류된 후속 셀을 확인하세요. 독립적인 계산은 계속됩니다.
- 첫 실행과 취소 직후에는 계산기 초기화 시간이 필요합니다. 요청 한 건의 계산 한도는 45초입니다. 문서는 최대 200셀, 5 MiB까지 저장할 수 있습니다. 복사는 localhost 또는 HTTPS에서 사용할 수 있습니다.

## 과목별 문서

기존 문서를 저장한 후 **예제 모음**에서 과목을 선택하세요. 각 문서는 계산한 결과와 함께 열립니다. 다음 입력을 바꾸고 **전체 재계산**을 누르면 표와 그래프가 어떻게 달라지는지 확인할 수 있습니다.

| 과목 | 바꿀 입력 | 확인할 결과 |
| --- | --- | --- |
| 경제학 | 소득 12 → 16, 가격 2 → 4 | 예산선과 무차별곡선의 접점 (3, 6) → (2, 8), 예산선의 기울기 −2 → −4, 자기 가격탄력성 −1 |
| 계량경제학 | 마지막 행 `2,4` → `2,5` | OLS 기울기 3/2 → 2, 잔차 제곱합 1/6 → 2/3 |
| 수학 | 로그함수 전개 차수 3 → 5 | x=1에서 5/6 → 47/60, 0부터 1까지 원함수의 적분은 2ln(2)−1 |
| 공학 | 초기 변위 1 → 2 | 감쇠진동의 변위와 속도가 두 배로 변하고 표본별 기호해·수치해의 절대 차이가 10⁻⁷ 미만 |

**변경된 셀 재계산**은 아직 실행하지 않은 셀, 수정한 셀과 영향을 받는 후속 셀을 갱신합니다. 결과의 적용 조건이 달라졌거나 분기가 없어졌다면 후속 셀에서 다시 연결할 답을 선택하세요. **내보내기 → Markdown 다운로드**로 설명, 수식과 결과를 옮길 수 있습니다. [예제별 입력·기대값·오차와 한계](docs/examples.md#과목별-문서)를 확인하세요.

## 연산 찾기

| 주제 | 명령 예시 |
| --- | --- |
| 식의 변환과 평가 | `/exact`, `/evaluate`, `/transform`, `/verify`, `/simplify`, `/factor`, `/expand`, `/substitute`, `/numeric` |
| 방정식과 해집합 | `/solve`, `/inequality`, `/reduce`, `/root`, `/complex` |
| 미적분과 급수 | `/diff`, `/implicit`, `/limit`, `/integrate`, `/definite`, `/multiple`, `/taylor`, `/sum` |
| 선형대수 | `/matrix`, `/basis`, `/eigen`, `/decompose`, `/svd` |
| 미분과 최적화 | `/gradient`, `/differential`, `/jacobian`, `/hessian`, `/minimize`, `/maximize`, `/statics` |
| 미분방정식과 동학 | `/ode`, `/ivp`, `/phase`, `/recurrence`, `/bellman` |
| 확률과 자료 분석 | `/distribution`, `/moments`, `/data`, `/stats`, `/test`, `/ols`, `/mle` |
| 변환과 공학 | `/laplace`, `/fourier`, `/dft`, `/control`, `/heat` |
| 사용자 함수와 시각화 | `/define`, `/sweep`, `/plot`, `/contour`, `/surface` |

[주제별 명령 예제](docs/specification.md#추가-인수-예제)에서 각 입력과 결과를, [연산별 지원 범위](docs/architecture.md#후속-결정)에서 판정 기준과 한도를 확인하세요.

기본 방정식과 다항 연립의 기호해를 확인하고 초깃값이나 구간을 지정해 수치로도 탐색할 수 있습니다. 완전성을 증명하지 못한 해와 그래프의 연결이 불분명한 구간은 따로 표시합니다. 입력 문법과 한도는 [기술 설계](docs/architecture.md)에 정리했습니다.

## 벡터와 행렬

‘기호와 차원’에서 열벡터와 행렬을 지정합니다. 행과 열에는 양의 정수 또는 같은 차원을 뜻하는 문자 한 개를 씁니다. 예를 들어 `x^T A x`에 열벡터 `x`의 크기 `n`과 행렬 `A`의 크기 `n × n`을 지정합니다. 그래디언트에서 `x`를 선택하면 대칭 가정에 따른 기울기 차이를 볼 수 있습니다. 지정값에는 `[1;2]`와 `[1,2;0,3]`처럼 열을 쉼표, 행을 세미콜론으로 나눕니다.

성분별 계산은 `x^2+x y+y^2`의 그래디언트·헤시안이나 `[x y;y^2]`의 야코비안에서 `x`, `y`를 순서대로 선택하세요. 기호 행렬 미분은 선형 사상, 이차형식과 제곱 노름의 합을 중심으로 지원합니다.

## 최적화

`/minimize` 또는 `/maximize`에서 결정변수를 순서대로 선택하고 제약을 적습니다. 열린 끝의 한계값과 실제로 도달하는 최적점을 구분합니다.

| 예제 | 입력과 설정 | 확인할 결과 |
| --- | --- | --- |
| 열린 경계 | `(x-2)^2` 최소화, `0<x<1` | 하한 1, 미도달. 오른쪽에 등호를 넣으면 최소점 1 |
| 등식 제약 | `x^2+y^2` 최소화, `x+y=1` | 유일한 전역 최소점 (1/2, 1/2), 최솟값 1/2 |
| 선형계획 | `x+y` 최대화, `x>=0, y>=0, x+y<=1` | 선분 전체에서 최댓값 1 |
| 릿지 | 예제 모음의 ‘같은 열이 두 개인 릿지’ 실행 후 첫 답에 `λ=10` 대입 | 잔차 제곱합 5, 벌점 5, 목적값 10 |

유리수 선형계획, 선형 등식 제약 이차식, 최소제곱과 릿지를 지원합니다. 일반 제약의 KKT 후보는 충분조건을 별도로 확인하며, 전체 해나 전역성을 증명할 수 없으면 미확인 범위를 표시합니다. [예제 문서와 샘플](docs/examples.md)과 [지원 범위](docs/architecture.md)를 참고하세요.

## 검증

```sh
uv sync --locked
uv run ruff format --check engine tests
uv run ruff check engine tests
uv run pytest
pnpm run lint
pnpm test
pnpm run build
pnpm exec playwright install chromium --only-shell
pnpm run e2e
```

예제 입력이나 계산기가 바뀌어 저장 결과를 갱신할 때는 `UPDATE_LESSONS=1 pnpm exec vitest run scripts/lessons.test.ts`를 실행하세요. 네 문서를 실제 엔진으로 다시 생성합니다. [예제 검사](tests/browser/lessons.spec.ts)는 입력 수정 후 재계산과 파일 복원, 내보내기를 확인합니다.

GitHub Pages 설명서를 재생성·빌드할 때는 `UPDATE_MANUAL=1 pnpm exec vitest run site/verify.test.ts` 후 `node site/build.mjs`를 실행하세요. `docs-dist/`에 정적 사이트가 생성됩니다.

## 한 식에서 계산을 이어 가기

LaTeX로 $ax=b$를 입력하고 `/solve`에서 미지수 $x$를 선택합니다. 실수 범위에서 가온셈은 계수에 따라 달라지는 답을 함께 보여줍니다.

| 조건 | 해 |
| --- | --- |
| $a\ne 0$ | $x=b/a$ |
| $a=0$, $b=0$ | 모든 실수 |
| $a=0$, $b\ne 0$ | 해 없음 |

첫 번째 답에 $a=3$, $b=1$을 대입하면 정확한 값 $1/3$을 얻습니다. 필요한 자릿수로 근삿값을 구하거나, 조건을 포함한 결과를 Markdown 문서에 붙여 넣을 수 있습니다.

## 설계 문서

- [작업 화면과 계산 규칙](docs/design.md)에서 세 제품을 참고한 설계 결정과 입력부터 결과 재사용까지의 흐름을 볼 수 있습니다.
- [과목별 문서와 샘플 입출력](docs/examples.md)에서 약분과 그래프, 조건별 방정식 풀이, 행렬 미분, 릿지 회귀 등의 기대 결과를 확인할 수 있습니다.
- [프로젝트 제안과 개발 순서](docs/proposal.md)에서 개발 순서와 각 버전의 구현 범위를 설명합니다.
- [기능 명세와 검증 예제](docs/specification.md)에서 수식 입력, 결과 판정, 시각화, 행렬 미적분과 최적화의 기대 동작을 정의합니다.
- [기술 설계와 초기 결정](docs/architecture.md)에서 브라우저 계산 구조, 연산별 지원 범위와 미결 사항을 정리합니다.

오픈소스 배포를 목표로 하며 라이선스는 아직 정하지 않았습니다.
