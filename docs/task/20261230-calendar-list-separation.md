---
name: 20261230-calendar-list-separation
title: 2026-12-30 달력 기본 화면과 목록 화면 분리
description: 학생·선생님 기본 화면은 달력 중심으로 줄이고 전체 수업 목록은 별도 화면으로 제공한다.
tags: [task, ui, ux, calendar]
aliases: []
created: 2026-12-30
updated: 2026-12-30
---

# 2026-12-30 — 달력 기본 화면과 목록 화면 분리

## 목표

모바일 기본 화면에서 긴 예약 리스트를 제거하고 주/월 달력을 우선 노출한다. 상세 목록과 기존 취소/철회 기능은 각각 별도 화면에 유지한다.

## 완료 기준

- [x] 학생 기본 화면에는 달력·날짜별 단건 신청과 수업 목록 이동만 남는다.
- [x] 선생님 기본 화면에는 대기 신청 관리와 달력이 남고, 전체 booking list는 별도 화면으로 이동한다.
- [x] 학생/선생님 목록 화면에서도 취소·철회·승인 동작과 결과 메시지가 계속 작동한다.
- [x] 목록 화면은 기본 페이지에서 링크로 찾을 수 있고 인증/권한 정책을 유지한다.
- [x] lint, typecheck, build 및 Playwright를 확인한다.
- [x] 로컬 전용 검수 데이터를 유지하고 운영 DB/배포는 변경하지 않는다.

## 구현 메모

- 학생 기본 달력의 긴 대기 신청·다가오는 예약·지난 예약 목록을 `/me/reservations/list`로 옮기고, 기본 화면에는 목록 이동 버튼만 남겼다.
- 선생님 기본 `/admin`에서 전체 예약 리스트를 제거하고 `/admin/classes`를 추가했다. 대기 신청 검토와 주/월 달력은 기본 화면에 유지한다.
- 취소·철회·기존 예약 승인 후 원래 목록 경로로 돌아가도록 제한된 `returnTo`를 전달한다.
- 로컬 예약 fixture와 기존 RLS를 유지했다. DB schema, 운영 DB, 배포는 변경하지 않았다.
- `npm run lint`, `npm run typecheck`, isolated `npm run build`, `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3211 npm run test:e2e` (11/11) 통과.
