---
name: 20261214-mobile-hosting
title: 2026-12-14 HTTPS 호스팅·모바일 PWA 검수
description: Next.js 앱에 고정 HTTPS 주소를 제공하고 실제 모바일 학생 예약·푸시 흐름을 검수한다.
tags: [task, hosting, mobile, pwa, push]
aliases: []
created: 2026-12-14
updated: 2026-12-14
---

# 2026-12-14 — HTTPS 호스팅·모바일 PWA 검수

## 현재 전제
- M3 웹앱 코드와 Playwright 기본 스모크 테스트는 구현되어 있다.
- Supabase DB migration `20261214000100`, `20261214000200`이 적용됐다. 프로젝트 ref는 `wilvmykpuecsexqtuimk`; CLI 환경 표시는 `production`이다. 사용자가 검수용으로 사용하기로 했다.
- `dispatch-push` Edge Function, VAPID secrets, Vault cron secret, 1분 Cron이 활성화됐고 빈 큐 호출은 HTTP 200을 반환한다.
- Next.js 앱은 호스팅에 배포되지 않았다. 로컬 `.env.local`에는 공개 설정만 있고 Git에서 제외된다.
- 사용자는 선생님/학생 테스트 계정을 제공했다. 계정 role/status를 검증 전제로 두지 말고 read-only로 확인한다. 비밀번호·OTP는 받거나 문서에 저장하지 않는다.
- 세션 출력에 legacy `service_role` 키가 노출됐다. 사용자는 모바일 테스트를 마친 뒤 마지막에 교체하길 원한다. 교체 전 키를 다시 조회·출력·배포하지 않는다.

## TODO
1. [ ] 기존 호스팅 주소가 있는지 확인한다. 없으면 Vercel HTTPS preview 배포를 준비한다.
2. [ ] 유료 플랜 또는 추가 비용이 요구되면 멈추고 사용자에게 확인한다.
3. [ ] HTTPS URL에 맞춰 앱 환경변수와 Supabase Auth Site URL/redirect allowlist를 설정한다.
4. [ ] 제공된 두 테스트 계정이 각각 active admin/student인지 읽기 전용으로 확인한다.
5. [ ] 모바일 홈 화면 설치, 학생 알림 구독/해제, 예약·승인·취소 푸시 실제 수신을 검수한다.
6. [ ] 검수 후 legacy `service_role` 자격 증명을 교체하고, 사용 중인 호스팅 환경을 새 값으로 갱신한다.

## 완료 기준
- 학생이 HTTPS 호스트에서 PWA를 설치하고 로그인할 수 있다.
- 학생이 모바일 기기에서 푸시를 명시적으로 허용·해제할 수 있다.
- 확정·취소 및 설정된 리마인더 알림이 테스트 예약에서 실제 도착한다.
- 비밀 키를 저장소/대화에 노출하지 않고, 테스트 후 legacy key 교체가 끝난다.

## 다음 세션 시작
먼저 `STATE.md`와 이 task note를 읽는다. CLI는 이미 기존 Supabase 프로젝트에 연결돼 있으므로 `supabase link`나 migration repair를 반복하지 않는다. 앱 호스팅·도메인 설정은 새 외부 변경이므로 비용과 배포 범위를 확인하고 진행한다.
