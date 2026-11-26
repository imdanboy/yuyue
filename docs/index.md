---
name: index
title: yuyue Project Wiki (MOC)
description: yuyue 프로젝트 위키 진입점. 제품 기획·결정·할 일과 작업 산출물 라우팅.
tags: [moc, index]
aliases: [README, home]
created: 2026-11-26
updated: 2026-11-26
---

# yuyue Project Wiki

프로젝트 문서의 라우팅 진입점. 먼저 description으로 필요한 노트만 고른다.

위키 규약은 `~/wiki/WIKI-CONVENTIONS.md`를 따른다. 이 폴더(`docs/`)가 프로젝트 위키 root다.

프로젝트 목표·반복 개선 원칙은 [RESEARCH.md](../RESEARCH.md), 에이전트 행동 규칙은 [AGENTS.md](../AGENTS.md), 현재 상태는 [STATE.md](../STATE.md)를 참고한다.

## 바로가기

- [[/todos]] — 장기·크로스컷팅 backlog. 당일 작업은 `task/`.
- [[/ideas]] — 분류 전 아이디어와 관찰.

## Wiki

- [[/wiki/project-brief]] — 초대 기반 학원 예약 PWA 기획서와 MVP 범위. 홈위키 기획서에서 가져온 저장소 내 사본.
- [[/wiki/decision-log]] — 제품·아키텍처의 지속되는 결정과 결정 이유.

## 작업 산출물

시간순 산출물은 MOC에 개별 나열하지 않는다. 폴더를 둘러보거나 검색한다.

- `docs/task/` — 날짜별 작업 명세. 복잡한 작업은 `/llm-wiki:project-new-task`로 생성.
- `docs/reports/` — 일일·주간·마일스톤 보고.
- `docs/logs/` — 세션 중간 산출물; git에서 제외.
- `docs/raw/` — 원본 참고자료. 정제한 지식은 `docs/wiki/`에 둔다.
