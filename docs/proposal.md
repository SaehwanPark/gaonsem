# 프로젝트 제안과 개발 순서

[가온셈](../README.md) · [기능 명세](specification.md) · [기술 설계](architecture.md)

## 풀고 싶은 문제

수식을 유도하다 보면 같은 식을 여러 방식으로 다루게 된다. 해석적으로 풀고, 특수한 값에서 답이 달라지는지 살피고, 숫자를 넣어 그래프와 비교하고, 마지막에는 보고서에 옮긴다. 이 과정에서 소수로 바꾼 값만 남거나 분모가 0이 될 수 있다는 조건을 잃으면 다음 계산까지 틀릴 수 있다.

가온셈은 이 과정을 브라우저의 한 작업 문서에서 이어 가도록 한다. 수식 편집에 익숙한 사용자는 LaTeX를 직접 쓰고, 명령을 모르는 사용자도 자동완성과 설정 창을 통해 같은 연산을 선택할 수 있다.

## 세 가지 대표 작업

1. **식의 의미를 보존하며 변형한다.** $(x^2-1)/(x-1)$을 약분하고, $x=1$의 제외 조건을 확인한다. 원식과 결과를 겹쳐 그려 빠진 점을 확인한 후 설명과 함께 복사한다.
2. **자료와 모델을 비교한다.** 관측점과 함수 곡선을 한 좌표계에 놓는다. 매개변수를 바꿔 예측이 어떻게 달라지는지 보고, 선택한 값과 원래 수식을 함께 저장한다.
3. **최적해를 유도하고 검증한다.** 릿지 회귀의 목적함수를 벡터로 미분한다. 정상방정식을 얻고 해가 유일한 조건을 확인한 다음, 작은 자료를 대입해 잔차와 적합 결과를 검토한다.

## 권장 개발 순서

각 단계는 앞 단계의 결과를 다시 입력으로 사용한다. 단계별 완료 여부는 [검증 예제](specification.md)로 판단한다.

| 단계 | 제공 범위 | 다음 단계로 넘어가는 기준 |
| --- | --- | --- |
| 기술 검증 | 수식 하나를 편집기에서 계산 워커로 보내고 결과를 렌더링 | 큰 정수의 왕복, 계산 취소와 재실행, 잘못된 입력의 위치 표시를 실제 브라우저에서 확인 |
| 첫 사용 가능 버전 | 정수·유리수·기호식, 단순화·전개·인수분해·대입, 미분, 단변수 방정식과 선형 연립, 임의정밀도 평가, 2D 함수와 자료점 | 대표 작업 1과 2를 수행하고 문서를 다시 열어 같은 조건에서 재계산 |
| 다변수 계산 | 실수 벡터·행렬 연산, 편미분, 그래디언트·야코비안·헤시안 | 기호 차원으로 릿지 목적함수를 미분하고 작은 수치 예로 교차 확인 |
| 기호 최적화 | 단변수 극값, 최소제곱·릿지, 등식 제약 이차문제, 이후 유리수 선형계획과 일반 제약 조건 분석 | 대표 작업 3과 제약 이차문제에서 해, 목적값, 최적성 근거를 함께 제시 |

첫 버전부터 기호의 종류, 차원과 가정을 기록할 자리를 둔다. 일반적인 행렬 미분이나 최적화 전체를 첫 출시 조건으로 삼지 않는다.

## 구현 현황

0.1.0에서 기술 검증과 첫 사용 가능 버전의 대표 작업 1·2를 구현했다. 입력부터 정적 호스팅 빌드, 조건을 포함한 재사용과 복원까지 Chromium에서 검사한다.

0.2.0에서 실수 열벡터와 행렬의 기호 차원, 성분별 미분, 이차형식과 릿지의 그래디언트·헤시안, 선형 사상의 야코비안을 구현했다.

0.3.0에서 대표 작업 3과 최적화 판정 예제를 구현했다. 단변수의 정상점·미분 경계·열린 끝, 선형 등식 제약 이차식, 유리수 선형계획, 릿지의 순위 부족과 잔차를 검사한다. 일반 제약은 제한된 다항식 문제에서 KKT 후보와 충분조건을 분석한다.

## 범위와 진행 기록

[계산 문서 로드맵](https://github.com/SaehwanPark/gaonsem/issues/4)의 단계 번호와 실제 변경 이력의 버전은 별개다. 0.4.0부터 0.50.0까지 적용한 연산과 검증 순서를 아래에 기록했다. [과목별 문서](examples.md#과목별-문서)로 모델의 입력을 바꿔 다시 계산할 수 있다. 수치 최적화는 기호해를 대조하거나 해석적으로 풀지 못한 문제를 탐색하는 경로로 둔다. 초기에는 자연어 질의, 임의 코드 실행, 범용 수학 언어 호환을 목표로 삼지 않는다.

## 추가 구현

### 입력과 정의 조건

- [0.4.0 · #5](https://github.com/SaehwanPark/gaonsem/issues/5) 미지원 함수 호출과 잘못된 인수를 실행 전에 표시한다.
- [0.5.0 · #6](https://github.com/SaehwanPark/gaonsem/issues/6) 원주율과 자연상수의 정확식과 근삿값을 구분한다. 형식 1에서 사용하던 기호는 변수로 유지한다.
- [0.6.0 · #7](https://github.com/SaehwanPark/gaonsem/issues/7) 성분별 미분의 공통 유효 조건을 표시하고 지정값과 후속 대입에서 다시 검사한다.

### 미적분과 급수

- [0.7.0 · #8](https://github.com/SaehwanPark/gaonsem/issues/8) 홀수 분모의 실수 거듭제곱과 양수 밑의 기호 지수 미분을 지원한다.
- [0.8.0 · #9](https://github.com/SaehwanPark/gaonsem/issues/9) 삼각·역삼각·쌍곡함수와 역함수 주값, 탄젠트 극점 분리를 지원한다.
- [0.9.0 · #10](https://github.com/SaehwanPark/gaonsem/issues/10) 극한에서 접근 방향별 값, 접근 불가, 진동과 미해결을 구분한다.
- [0.10.0 · #11](https://github.com/SaehwanPark/gaonsem/issues/11) 부정적분에서 구간별 적분상수와 도함수 검산 결과를 제공한다.
- [0.11.0 · #12](https://github.com/SaehwanPark/gaonsem/issues/12) 정적분의 방향, 이상적분 수렴과 코시 주값을 구분한다.
- [0.12.0 · #13](https://github.com/SaehwanPark/gaonsem/issues/13) 수치적분에서 목표 오차, 평가 예산과 실제 오차 추정치를 제공한다.
- [0.13.0 · #14](https://github.com/SaehwanPark/gaonsem/issues/14) 반복 적분에서 순서와 변수 경계를 편집하고 중간 결과를 확인한다.
- [0.14.0 · #15](https://github.com/SaehwanPark/gaonsem/issues/15) 테일러 다항식의 최고차수, 나머지 차수와 근사 출처를 표시한다.
- [0.15.0 · #16](https://github.com/SaehwanPark/gaonsem/issues/16) 유한합과 무한급수의 수렴 조건과 멱급수 양 끝을 분리한다.

### 복소수와 선형대수

- [0.16.0 · #17](https://github.com/SaehwanPark/gaonsem/issues/17) 셀별 복소수 모드에서 주가지, 극형식과 복소수 방정식 해를 재사용한다.
- [0.17.0 · #18](https://github.com/SaehwanPark/gaonsem/issues/18) 행렬식·역행렬·기약 행 사다리꼴과 피벗별 랭크를 계산한다.
- [0.18.0 · #19](https://github.com/SaehwanPark/gaonsem/issues/19) 영공간·열공간·행공간의 기저와 차원을 표시한다.
- [0.19.0 · #20](https://github.com/SaehwanPark/gaonsem/issues/20) 특성다항식, 고유공간과 수 체계에 따른 대각화 판정을 제공한다.
- [0.20.0 · #21](https://github.com/SaehwanPark/gaonsem/issues/21) 피벗 LU와 축소 QR의 재구성 및 선형계 잔차를 제공한다.
- [0.21.0 · #22](https://github.com/SaehwanPark/gaonsem/issues/22) 축소 SVD와 절단 의사역행렬, 수치 랭크와 최소노름해를 표시한다.

### 방정식과 최적화

- [0.22.0 · #23](https://github.com/SaehwanPark/gaonsem/issues/23) 일변수 부등식의 교집합과 두 변수 선형 영역의 반복 적분 연결을 지원한다.
- [0.23.0 · #24](https://github.com/SaehwanPark/gaonsem/issues/24) 다항 연립식의 실근 튜플과 자유변수를 원식에 대입해 확인한다.
- [0.24.0 · #25](https://github.com/SaehwanPark/gaonsem/issues/25) 구간 이분법과 초기 벡터 뉴턴법의 근사 후보 및 종료 사유를 표시한다.
- [0.25.0 · #26](https://github.com/SaehwanPark/gaonsem/issues/26) 가중 로그효용과 콥–더글러스 수요, 간접효용과 예산 승수를 검산한다.
- [0.26.0 · #27](https://github.com/SaehwanPark/gaonsem/issues/27) 조건부 수요의 편미분·탄력성과 예산 승수를 비교하는 셀을 연결한다.
- [0.27.0 · #28](https://github.com/SaehwanPark/gaonsem/issues/28) 수치 최적화에서 시작점별 후보, 목적값, 제약 위반량과 종료 사유를 표시한다.

### 미분방정식과 동학

- [0.28.0 · #29](https://github.com/SaehwanPark/gaonsem/issues/29) 선언한 미지 함수와 도함수로 상미분방정식의 일반해와 초기·경계 조건을 검산한다.
- [0.29.0 · #30](https://github.com/SaehwanPark/gaonsem/issues/30) 연립 초기값 문제에서 적응형 시간 적분과 상태 그래프·표를 연결한다.
- [0.30.0 · #31](https://github.com/SaehwanPark/gaonsem/issues/31) 2차원 자율계의 평형점 검산, 선형화와 위상도를 표시한다.
- [0.31.0 · #32](https://github.com/SaehwanPark/gaonsem/issues/32) 스칼라와 선형 벡터 점화식에서 정상상태 후보와 이산 경로를 계산한다.
- [0.32.0 · #33](https://github.com/SaehwanPark/gaonsem/issues/33) 유한기간 후진귀납과 할인 무한기간 가치반복에서 상태별 가치와 행동 정책을 보여 준다.

### 자료와 확률·통계

- [0.33.0 · #34](https://github.com/SaehwanPark/gaonsem/issues/34) CSV·탭 자료를 브라우저에서 미리 보고 선택한 열을 행렬과 산점도에 연결한다.
- [0.34.0 · #35](https://github.com/SaehwanPark/gaonsem/issues/35) 이항·포아송·정규·지수·t·카이제곱·F 분포의 질량 또는 밀도, 누적·꼬리확률과 분위수를 계산한다.
- [0.35.0 · #36](https://github.com/SaehwanPark/gaonsem/issues/36) 분포·확률표·밀도에서 변환한 기댓값과 분산, 결합표에서 공분산을 계산한다.
- [0.36.0 · #37](https://github.com/SaehwanPark/gaonsem/issues/37) 관측 열의 평균·중앙값·표본 및 모집단 분산·표준편차와 공분산·상관계수를 계산한다.
- [0.37.0 · #38](https://github.com/SaehwanPark/gaonsem/issues/38) 한 표본·Welch·대응표본 t와 정확 이항 검정에 대립 방향, p값, 신뢰구간과 판단 근거를 표시한다.
- [0.38.0 · #39](https://github.com/SaehwanPark/gaonsem/issues/39) 선형회귀에서 반응·설명 열과 절편을 고르고 고전적 공분산 및 HC1 계수표를 비교한다.
- [0.39.0 · #40](https://github.com/SaehwanPark/gaonsem/issues/40) 관측별 로그우도를 합산하고 추정치, 점수벡터, 관측정보와 표준오차를 계산한다.

### 공학수학

- [0.40.0 · #41](https://github.com/SaehwanPark/gaonsem/issues/41) 단측 라플라스 변환과 수렴 반평면, 인과적 역변환 및 원점 초기값 문제를 검산한다.
- [0.41.0 · #42](https://github.com/SaehwanPark/gaonsem/issues/42) 실수 푸리에 급수 계수·부분합과 연속 각주파수 변환·역변환을 제공한다.
- [0.42.0 · #43](https://github.com/SaehwanPark/gaonsem/issues/43) 균일 표본의 단측 이산 푸리에 스펙트럼과 위상, 역변환 오차를 제공한다.
- [0.43.0 · #44](https://github.com/SaehwanPark/gaonsem/issues/44) 전달함수와 상태공간의 극점·안정성, 단위 계단 응답과 보드 선도를 표시한다.
- [0.44.0 · #45](https://github.com/SaehwanPark/gaonsem/issues/45) 고정 경계의 1차원 열방정식을 시간 슬라이더와 시공간 열지도로 탐색한다.

### 계산 문서와 시각화

- [0.45.0 · #46](https://github.com/SaehwanPark/gaonsem/issues/46) 함수 정의 셀을 추가하고 이후 셀의 호출·미분·대입과 변경 전파를 지원한다.
- [0.46.0 · #47](https://github.com/SaehwanPark/gaonsem/issues/47) 매개변수 목록·등간격 구간에서 조건과 상태를 행별로 기록하고 유효한 값만 그래프로 연결한다.
- [0.47.0 · #48](https://github.com/SaehwanPark/gaonsem/issues/48) 전체 또는 변경된 계산 셀을 의존 순서대로 한 번씩 실행하고 진행·취소·실패·보류 상태를 표시한다.
- [0.48.0 · #49](https://github.com/SaehwanPark/gaonsem/issues/49) 두 축의 등고선·등식·부등식 공통 영역과 최적점을 겹쳐 보고 SVG로 저장할 수 있다.
- [0.49.0 · #50](https://github.com/SaehwanPark/gaonsem/issues/50) 함수 곡면을 회전·확대하고 고정 축의 단면과 좌표표, 같은 격자의 등고선을 함께 살필 수 있다.
- [0.50.0 · #51](https://github.com/SaehwanPark/gaonsem/issues/51) 과목별 예제 네 문서에서 저장된 계산과 설명을 읽고, 입력을 바꿔 일괄 재계산한 뒤 Markdown으로 내보낼 수 있다.
