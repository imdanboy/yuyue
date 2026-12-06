---
name: 20261206-auth-flow-fix
title: 2026-12-06 초대 이메일 발송 흐름 수정
description: 가입 차단 설정과 호환되도록 Admin Invite API와 기본 초대 이메일 콜백을 사용한다.
tags: [task, m1, auth, supabase, fix]
aliases: []
created: 2026-12-06
updated: 2026-12-06
---

# 2026-12-06 — 초대 이메일 발송 흐름 수정

## TODO
1. [x] 공개 가입 비활성화 상태에서도 동작하도록 초대 이메일 발송을 Admin Invite API로 전환
2. [x] 기본 초대 이메일 콜백 처리를 구현하고 설정 안내를 갱신
3. [x] SMTP 제한과 Auth API 오류를 사용자가 구분할 수 있도록 안내
4. [x] 정적 검사와 빌드 수행
5. [x] 사용자 확인: 초대 메일 수신·수락 후 `student/active` 프로필 생성
6. [x] 사용자 확인: 초대 재사용 차단과 `suspended` 접근 차단

## 작업 내용

### 목표

테스트에서 확인된 `Signups not allowed for this instance` 오류를 해결한다. 공개 가입은 계속 비활성화하고, Supabase 공식 Admin Invite 흐름으로 수강생 이메일을 확인한 후 초대를 소비한다.

### 컨텍스트

- Auth 로그에서 Admin API 사용자 생성은 성공하고 `/otp`가 422로 실패했다. 미확인 Admin 생성 계정을 OTP 로그인으로 넘기는 기존 설계가 전역 가입 차단과 맞지 않는다.
- Supabase `inviteUserByEmail`은 초대 전용 사용자 생성을 지원한다. 기본 Invite user 메일의 fragment 세션을 앱 콜백에서 쿠키 세션으로 저장한다.
- 이미 만들어진 미확인 테스트 계정은 같은 이메일로 재초대 가능한지 Supabase Invite API 동작을 통해 확인한다.
- 기본 SMTP가 외부 테스트 주소를 허용하지 않는 문제는 이 422와 별도다.

### 완료 기준

- 초대 이메일 발송에서 `/otp`를 호출하지 않는다.
- 기본 Invite user 이메일 링크를 처리하고, 인증 후에만 DB 초대를 소비한다.
- Auth 로그의 가입 차단 오류를 해결하며, SMTP 제한은 별도 안내한다.
- lint, 타입 검사, 빌드가 통과한다.

### 검증

- `npm run lint`
- `npm run typecheck`
- `npm run build`
- 프로젝트 자격 증명에 의존하는 실제 Auth 이메일 전달은 사용자가 Supabase에서 재검증한다.
- 사용자가 Supabase Auth 초대 이메일을 수신·수락했고, DB에서 `student/active`를 확인했다.
- 사용자가 초대 재사용 차단과 정지 계정의 접근 거부도 확인했다.
