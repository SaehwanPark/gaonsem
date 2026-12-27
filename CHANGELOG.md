# 변경 이력

## 0.58.0 · 2026-12-26

- [#107](https://github.com/SaehwanPark/gaonsem/pull/107) 명령어 선택 인터페이스를 개선해 처음 사용자도 매뉴얼 없이 연산을 쉽게 찾도록 했습니다. 팝오버에 자주 쓰는 연산 10개와 `전 → 후` 예시를 먼저 표시하고 나머지는 접힌 분야별 그룹으로 정리했으며, 동의어·공백 무시·`/op` 랭킹 검색과 하단 공간 부족 시 위로 펼치는 동작을 추가했습니다. 입력 형태(등식, 부등식, 행렬, 단변수·다변수 식, 표)에 맞는 추천 연산 칩 3~4개를 셀 제어 줄에 바로 노출합니다.

## 0.57.0 · 2026-12-25

- 기호계산 개선 보고서 §6의 로지스틱 회귀 기호 유도(합 보존 미분, 합성 데이터 검산 2건, 완전 분리 반례)와 §6.4 대표 계약 8종, 저장·복원 및 Markdown/Python 내보내기 통합 검증을 추가했습니다.

## 0.56.0 · 2026-12-25

- 재현 가능한 유도와 연구 산출물 내보내기: 선택적 셀 이름(`label`), 가정·기호 선언 요약 및 중간 식/근거 포함 여부를 고르는 Markdown 내보내기, 지원 범위와 미평가 항목을 명시하는 Python/R/Julia 코드 내보내기, 일괄 변환 헬퍼를 추가했습니다.

## 0.55.0 · 2026-12-25

- 특수함수(`gamma`, `loggamma`, `digamma`/`psi`, `trigamma`, `beta`, `erf`, `erfc`, `lambertw`)의 파싱·정의역 조건·미분·적분·수치평가·왕복 직렬화와 음함수 미분(`/implicit`)을 추가했습니다.

## 0.54.0 · 2026-12-25

- 조건·매개변수 해석(`/reduce`: 실수 2차 이하 다항식의 `∃`/`∀` 한정사 제거, 퇴화 최고차항 분기 포함)과 조건부 KKT 1차 필요조건(`/kkt`, 전역성 미보장 명시)을 추가했습니다.

## 0.53.0 · 2026-12-25

- 추상 행렬 연산(`tr`, `det`, `logdet`, `inv`/`A^{-1}`, `diag`, `hadamard`/`\odot`, `eye`), 행렬 가정(`가역`, `양의 정부호`, `양의 준정부호`, `full rank`), 기호 전미분(`/differential`) 및 연쇄법칙·최소제곱 rank 유일해 조건 안내를 추가했습니다.

## 0.52.0 · 2026-12-25

- 목적별 식 변환(`/transform`: 정리, 계수 추출, 통분, 약분, 부분분수, 분자·분모, 삼각·로그·지수 변환, 트리 경로 기반 부분식 치환·변환), 동치성 검증(`/verify`: 동치·비동치 반례·판정 불가 구분), 부분식 선택 UI를 추가했습니다.

## 0.51.0 · 2026-12-25

- 기호 첨자·기호 상한 합과 곱(`\sum`, `\prod`), 미평가 적분·미분·극한·보류(`Hold`), 구간별 함수(`piecewise`), 미정의 기호 함수 선언과 도함수 합성, 변수 포획 방지 치환, 명시적 평가 명령(`/evaluate`)을 지원합니다.

## 0.50.0 · 2026-12-19

- [#98](https://github.com/SaehwanPark/gaonsem/pull/98) 과목별 예제 네 문서에서 저장된 계산과 설명을 읽고, 입력을 바꿔 일괄 재계산한 뒤 Markdown으로 내보낼 수 있습니다.

## 0.49.0 · 2026-12-19

- [#97](https://github.com/SaehwanPark/gaonsem/pull/97) 함수 곡면을 회전·확대하고 고정 축의 단면과 좌표표, 같은 격자의 등고선을 함께 살필 수 있습니다.

## 0.48.0 · 2026-12-19

- [#96](https://github.com/SaehwanPark/gaonsem/pull/96) 두 축의 등고선·등식·부등식 공통 영역과 최적점을 겹쳐 보고 SVG로 저장할 수 있습니다.

## 0.47.0 · 2026-12-19

- [#95](https://github.com/SaehwanPark/gaonsem/pull/95) 전체 또는 변경된 계산 셀을 의존 순서대로 한 번씩 실행하고 진행·취소·실패·보류 상태를 표시합니다.

## 0.46.0 · 2026-12-19

- [#94](https://github.com/SaehwanPark/gaonsem/pull/94) 매개변수 목록·등간격 구간에서 조건과 상태를 행별로 기록하고 유효한 값만 그래프로 연결합니다.

## 0.45.0 · 2026-12-19

- [#93](https://github.com/SaehwanPark/gaonsem/pull/93) 함수 정의 셀을 추가하고 이후 셀의 호출·미분·대입과 변경 전파를 지원합니다.

## 0.44.0 · 2026-12-19

- [#92](https://github.com/SaehwanPark/gaonsem/pull/92) 고정 경계의 1차원 열방정식을 시간 슬라이더와 시공간 열지도로 탐색합니다.

## 0.43.0 · 2026-12-19

- [#91](https://github.com/SaehwanPark/gaonsem/pull/91) 전달함수와 상태공간의 극점·안정성, 단위 계단 응답과 보드 선도를 표시합니다.

## 0.42.0 · 2026-12-19

- [#90](https://github.com/SaehwanPark/gaonsem/pull/90) 균일 표본의 단측 이산 푸리에 스펙트럼과 위상, 역변환 오차를 제공합니다.

## 0.41.0 · 2026-12-19

- [#89](https://github.com/SaehwanPark/gaonsem/pull/89) 실수 푸리에 급수 계수·부분합과 연속 각주파수 변환·역변환을 제공합니다.

## 0.40.0 · 2026-12-19

- [#88](https://github.com/SaehwanPark/gaonsem/pull/88) 단측 라플라스 변환과 수렴 반평면, 인과적 역변환 및 원점 초기값 문제를 검산합니다.

## 0.39.0 · 2026-12-19

- [#87](https://github.com/SaehwanPark/gaonsem/pull/87) 관측별 로그우도를 합산하고 추정치, 점수벡터, 관측정보와 표준오차를 계산합니다.

## 0.38.0 · 2026-12-19

- [#86](https://github.com/SaehwanPark/gaonsem/pull/86) 선형회귀에서 반응·설명 열과 절편을 고르고 고전적 공분산 및 HC1 계수표를 비교합니다.

## 0.37.0 · 2026-12-19

- [#85](https://github.com/SaehwanPark/gaonsem/pull/85) 한 표본·Welch·대응표본 t와 정확 이항 검정에 대립 방향, p값, 신뢰구간과 판단 근거를 표시합니다.

## 0.36.0 · 2026-12-19

- [#84](https://github.com/SaehwanPark/gaonsem/pull/84) 관측 열의 평균·중앙값·표본 및 모집단 분산·표준편차와 공분산·상관계수를 계산합니다.

## 0.35.0 · 2026-12-19

- [#83](https://github.com/SaehwanPark/gaonsem/pull/83) 분포·확률표·밀도에서 변환한 기댓값과 분산, 결합표에서 공분산을 계산합니다.

## 0.34.0 · 2026-12-19

- [#82](https://github.com/SaehwanPark/gaonsem/pull/82) 이항·포아송·정규·지수·t·카이제곱·F 분포의 질량 또는 밀도, 누적·꼬리확률과 분위수를 계산합니다.

## 0.33.0 · 2026-12-19

- [#81](https://github.com/SaehwanPark/gaonsem/pull/81) CSV·탭 자료를 브라우저에서 미리 보고 선택한 열을 행렬과 산점도에 연결합니다.

## 0.32.0 · 2026-12-19

- [#80](https://github.com/SaehwanPark/gaonsem/pull/80) 유한기간 후진귀납과 할인 무한기간 가치반복에서 상태별 가치와 행동 정책을 보여 줍니다.

## 0.31.0 · 2026-12-19

- [#79](https://github.com/SaehwanPark/gaonsem/pull/79) 스칼라와 선형 벡터 점화식에서 정상상태 후보와 이산 경로를 계산합니다.

## 0.30.0 · 2026-12-19

- [#78](https://github.com/SaehwanPark/gaonsem/pull/78) 2차원 자율계의 평형점 검산, 선형화와 위상도를 표시한다.

## 0.29.0 · 2026-12-19

- [#77](https://github.com/SaehwanPark/gaonsem/pull/77) 연립 초기값 문제에서 적응형 시간 적분과 상태 그래프·표를 연결한다.

## 0.28.0 · 2026-12-19

- [#76](https://github.com/SaehwanPark/gaonsem/pull/76) 선언한 미지 함수와 도함수로 상미분방정식의 일반해와 초기·경계 조건을 검산한다.

## 0.27.0 · 2026-12-19

- [#75](https://github.com/SaehwanPark/gaonsem/pull/75) 수치 최적화에서 시작점별 후보, 목적값, 제약 위반량과 종료 사유를 표시한다.

## 0.26.0 · 2026-12-19

- [#74](https://github.com/SaehwanPark/gaonsem/pull/74) 조건부 수요의 편미분·탄력성과 예산 승수를 비교하는 셀을 연결한다.

## 0.25.0 · 2026-12-19

- [#73](https://github.com/SaehwanPark/gaonsem/pull/73) 가중 로그효용과 콥–더글러스 수요, 간접효용과 예산 승수를 검산한다.

## 0.24.0 · 2026-12-19

- [#72](https://github.com/SaehwanPark/gaonsem/pull/72) 구간 이분법과 초기 벡터 뉴턴법의 근사 후보 및 종료 사유를 표시한다.

## 0.23.0 · 2026-12-19

- [#71](https://github.com/SaehwanPark/gaonsem/pull/71) 다항 연립식의 실근 튜플과 자유변수를 원식에 대입해 확인한다.

## 0.22.0 · 2026-12-19

- [#70](https://github.com/SaehwanPark/gaonsem/pull/70) 일변수 부등식의 교집합과 두 변수 선형 영역의 반복 적분 연결을 지원한다.

## 0.21.0 · 2026-12-19

- [#69](https://github.com/SaehwanPark/gaonsem/pull/69) 축소 SVD와 절단 의사역행렬, 수치 랭크와 최소노름해를 표시한다.

## 0.20.0 · 2026-12-19

- [#68](https://github.com/SaehwanPark/gaonsem/pull/68) 피벗 LU와 축소 QR의 재구성 및 선형계 잔차를 제공한다.

## 0.19.0 · 2026-12-19

- [#67](https://github.com/SaehwanPark/gaonsem/pull/67) 특성다항식, 고유공간과 수 체계에 따른 대각화 판정을 제공한다.

## 0.18.0 · 2026-12-19

- [#66](https://github.com/SaehwanPark/gaonsem/pull/66) 영공간·열공간·행공간의 기저와 차원을 표시한다.

## 0.17.0 · 2026-12-19

- [#65](https://github.com/SaehwanPark/gaonsem/pull/65) 행렬식·역행렬·기약 행 사다리꼴과 피벗별 랭크를 계산한다.

## 0.16.0 · 2026-12-19

- [#64](https://github.com/SaehwanPark/gaonsem/pull/64) 셀별 복소수 모드에서 주가지, 극형식과 복소수 방정식 해를 재사용한다.

## 0.15.0 · 2026-12-19

- [#63](https://github.com/SaehwanPark/gaonsem/pull/63) 유한합과 무한급수의 수렴 조건과 멱급수 양 끝을 분리한다.

## 0.14.0 · 2026-12-19

- [#62](https://github.com/SaehwanPark/gaonsem/pull/62) 테일러 다항식의 최고차수, 나머지 차수와 근사 출처를 표시한다.

## 0.13.0 · 2026-12-19

- [#61](https://github.com/SaehwanPark/gaonsem/pull/61) 반복 적분에서 순서와 변수 경계를 편집하고 중간 결과를 확인한다.

## 0.12.0 · 2026-12-19

- [#60](https://github.com/SaehwanPark/gaonsem/pull/60) 수치적분에서 목표 오차, 평가 예산과 실제 오차 추정치를 제공한다.

## 0.11.0 · 2026-12-19

- [#59](https://github.com/SaehwanPark/gaonsem/pull/59) 정적분의 방향, 이상적분 수렴과 코시 주값을 구분한다.

## 0.10.0 · 2026-12-19

- [#58](https://github.com/SaehwanPark/gaonsem/pull/58) 부정적분에서 구간별 적분상수와 도함수 검산 결과를 제공한다.

## 0.9.0 · 2026-12-19

- [#57](https://github.com/SaehwanPark/gaonsem/pull/57) 극한에서 접근 방향별 값, 접근 불가, 진동과 미해결을 구분한다.

## 0.8.0 · 2026-12-19

- [#56](https://github.com/SaehwanPark/gaonsem/pull/56) 삼각·역삼각·쌍곡함수와 역함수 주값, 탄젠트 극점 분리를 지원한다.

## 0.7.0 · 2026-12-19

- [#55](https://github.com/SaehwanPark/gaonsem/pull/55) 홀수 분모의 실수 거듭제곱과 양수 밑의 기호 지수 미분을 지원한다.

## 0.6.0 · 2026-12-19

- [#54](https://github.com/SaehwanPark/gaonsem/pull/54) 성분별 미분의 공통 유효 조건을 표시하고 지정값과 후속 대입에서 다시 검사한다.

## 0.5.0 · 2026-12-19

- [#53](https://github.com/SaehwanPark/gaonsem/pull/53) 원주율과 자연상수의 정확식과 근삿값을 구분한다. 형식 1에서 사용하던 기호는 변수로 유지한다.

## 0.4.0 · 2026-12-19

- [#52](https://github.com/SaehwanPark/gaonsem/pull/52) 미지원 함수 호출과 잘못된 인수를 실행 전에 표시한다.

## 0.3.0 · 2026-12-15

- [#3](https://github.com/SaehwanPark/gaonsem/pull/3) 최소화와 최대화에서 최적점·한계값·무한·실행 불가능·미판정을 구분한다. 릿지의 조건별 해와 잔차, 등식 제약 이차식 및 유리수 선형계획의 최적해를 확인할 수 있다. 시각 편집기 축약 문법, 가정의 정확한 비교와 슬라이더 미리보기도 보완했다. 좌표표와 Markdown에 관측값과 예측값을 함께 표시하며 분수 좌표가 제외점이면 예측을 생략한다.

## 0.2.0 · 2026-12-15

- [#2](https://github.com/SaehwanPark/gaonsem/pull/2) 실수 벡터·행렬의 차원 검사와 대칭 가정을 추가했다. 그래디언트, 야코비안, 헤시안과 지정값 대입 결과를 함께 확인할 수 있다.

## 0.1.0 · 2026-12-15

- [#1](https://github.com/SaehwanPark/gaonsem/pull/1) 브라우저 계산 문서를 추가했다. 원식의 정의 조건을 보존하며 정확식과 조건별 해를 대입·미분·고정밀 평가·그래프로 이어 쓸 수 있다. 워커 취소, 파일 복원과 Markdown 내보내기를 지원한다.

## 기록 규칙

완료한 수직 슬라이스마다 최신 항목을 위에 쓴다. 제목에 `a.b.c`와 날짜를 적고, 달라진 동작이나 내부 변경의 효과와 관련 PR을 남긴다. 아래에서 처음 해당하는 규칙 하나만 적용한다.

| 변경 | 다음 버전 | 1.2.3 기준 |
| --- | --- | --- |
| 코드와 런타임 동작 모두 그대로 | 항목 추가 및 버전 변경 없음 | 1.2.3 |
| 메이저 릴리스 | a를 1 올리고 b와 c를 0으로 초기화 | 2.0.0 |
| 사용자에게 의미 있는 동작·경험 변화 | b를 1 올리고 c를 0으로 초기화 | 1.3.0 |
| 그 밖의 구현 슬라이스 | c를 1 올림 | 1.2.4 |
