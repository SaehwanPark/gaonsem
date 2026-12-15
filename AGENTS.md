# 가온셈 작업 안내

[개발 순서](docs/proposal.md)에서 범위를 잡고 [기능 명세](docs/specification.md)의 예제로 완료 조건을 정한다. [기술 설계](docs/architecture.md)의 확정 사항과 후보를 구분한다.

- 구현 전 [개발 원칙](docs/development.md)을 읽는다. 도메인 규칙은 타입과 순수 함수로 표현하고 유닛 테스트로 계약을 명시한다.
- 코드나 런타임 동작이 바뀌지 않으면 테스트·CI를 실행하지 않고 [변경 이력](CHANGELOG.md)의 버전도 유지한다.
- 아래에서 작업에 해당하는 스킬만 읽는다. 여러 경계를 건드리면 함께 적용한다.

| 작업 | 스킬 |
| --- | --- |
| 수직 슬라이스 구현, GitHub 이슈 처리, PR 마무리 | [gaonsem-slice](.agents/skills/gaonsem-slice/SKILL.md) |
| 기호연산, 조건별 해집합, 미분·최적화 판정 | [gaonsem-math](.agents/skills/gaonsem-math/SKILL.md) |
| 파싱, 워커 통신·취소, 정밀도·문서 복원 | [gaonsem-roundtrip](.agents/skills/gaonsem-roundtrip/SKILL.md) |
| 수식 편집, 결과 카드, 그래프와 내보내기 | [gaonsem-ux](.agents/skills/gaonsem-ux/SKILL.md) |
