---
name: 20261214-mobile-hosting
title: 2026-12-14 HTTPS 호스팅·모바일 PWA 검수
description: Next.js 앱에 고정 HTTPS 주소를 제공하고 실제 모바일 학생 예약·푸시 흐름을 검수한다.
tags: [task, hosting, mobile, pwa, push]
aliases: []
created: 2026-12-14
updated: 2026-12-15
---

# 2026-12-14 — HTTPS 호스팅·모바일 PWA 검수

## 현재 전제
- M3 웹앱 코드와 Playwright 기본 스모크 테스트는 구현되어 있다.
- Supabase DB migration `20261214000100`, `20261214000200`이 적용됐다. 프로젝트 ref는 `wilvmykpuecsexqtuimk`; CLI 환경 표시는 `production`이다. 사용자가 검수용으로 사용하기로 했다.
- `dispatch-push` Edge Function, VAPID secrets, Vault cron secret, 1분 Cron이 활성화됐고 빈 큐 호출은 HTTP 200을 반환한다.
- 호스팅은 **Netlify Free**로 결정됐으며 Next.js 앱은 `https://yuyue-imdanboy.netlify.app`에 배포됐다. 로컬 `.env.local`에는 공개 설정만 있고 Git에서 제외된다.
- 사용자는 선생님/학생 테스트 계정을 제공했다. 계정 role/status를 검증 전제로 두지 말고 read-only로 확인한다. 비밀번호·OTP는 받거나 문서에 저장하지 않는다.
- 세션 출력에 legacy `service_role` 키가 노출됐다. 사용자는 모바일 테스트를 마친 뒤 마지막에 교체하길 원한다. 교체 전 키를 다시 조회·출력·배포하지 않는다.

## TODO
1. [x] Netlify에 GitHub 저장소를 연결하고 Free 플랜으로 HTTPS 배포한다. Netlify의 Next.js OpenNext adapter를 사용한다. `imdanboy/yuyue`의 `main` 브랜치가 연결됐고, 2026-12-14 Git-backed production deploy가 Published 상태임을 확인했다. Production은 공개, Deploy Previews는 비공개다.
2. [x] Netlify Free는 1개월 체험판이 아니다: 팀 플랜 `Free`, 월 300 크레딧 hard limit, 자동 충전 없음. 기존 사이트가 없었고 소규모 교습소 트래픽은 Free 한도 내에서 시작하는 것으로 판단했다. 프로덕션 배포 1회는 15 크레딧이며, 초과 시 사이트가 중지되므로 usage dashboard를 모니터링하고 유료 전환하지 않는다.
3. [x] HTTPS URL에 맞춰 앱 환경변수와 Supabase Auth Site URL/redirect allowlist를 설정한다. Netlify 앱 URL과 Supabase callback 경로가 배포 도메인으로 설정됐다.
4. [x] 제공된 두 테스트 계정이 각각 active admin/student인지 읽기 전용으로 확인한다. 2026-12-14 Supabase read-only query에서 선생님 `admin/active`, 학생 `student/active` 확인.
5. [x] 소유자가 앱 전용 Gmail 계정을 만들고 2단계 인증 및 앱 비밀번호를 설정한 뒤, Supabase Auth SMTP에 연결했다. Supabase Free의 `Magic Link or OTP` 템플릿에 `{{ .Token }}` 본문과 `yuyue 로그인 코드` 제목을 적용했다. `Invite User` 템플릿은 변경하지 않았다.
6. [x] 기존 회원 OTP 코드 로그인 UI·검증을 구현하고 자동 테스트했다. 관련 앱 변경사항을 GitHub `main`에 push하고 Netlify Git 연동 production 배포까지 확인했다.
7. [ ] iPhone PWA에서 알림 구독 해제, 취소·승인·리마인더 푸시 실제 수신을 검수한다. OTP 로그인, 알림 구독, 예약 확정 푸시 수신은 확인했다. 나머지 검증은 사용자 요청으로 보류하며, 실제 수업을 기다리지 않고 테스트 슬롯으로 재개할 수 있다.
8. [x] 유출된 legacy API 키를 폐기한다. push dispatcher를 새 secret API key로 전환·배포하고 legacy anon/service_role 키를 비활성화했다. Netlify는 이미 publishable key를 사용 중이며 service-role 키를 배포하지 않았다.

## 2026-12-14 진행 기록
- `npm run build`, `npm run lint`, `npm run typecheck` 성공, `npm run test:e2e` 6/6 통과.
- Netlify Free 팀에 `yuyue-imdanboy` 프로젝트를 만들고 프로덕션 배포했다. Netlify OpenNext runtime이 자동 적용됐고 HTTP 요청은 HTTPS로 301 리다이렉트한다. TLS 연결은 성립한다.
- 사용자가 기존 GitHub 저장소 연결을 마쳤다. Netlify API에서 repository URL `https://github.com/imdanboy/yuyue`, branch `main`, build command `npm run build`를 확인했고, 최신 배포가 `main` 커밋에서 Published 상태다.
- Netlify 사이트 환경에는 앱 URL, Supabase 공개 설정, VAPID 공개 키만 넣었다. `SUPABASE_SERVICE_ROLE_KEY`는 배포하지 않았다.
- Supabase `auth.site_url`과 callback allowlist를 변경했으며, `supabase config diff`에서 해당 두 설정의 원격 차이가 없는 것을 확인했다. 다른 원격 Auth 설정은 수정하지 않았다.
- iOS PWA에서 이메일 링크가 Chrome으로 열려 PKCE 컨텍스트가 갈라지는 문제를 피하도록, 기존 회원 로그인 UI를 8자리 이메일 OTP 코드 요청/앱 내 검증으로 변경했다. `shouldCreateUser: false`와 초대 전용 정책은 유지하며 코드 입력값은 저장하지 않는다. 코드는 승인받아 커밋/푸시하며, Supabase 로그인 이메일 템플릿에 `{{ .Token }}` 설정이 필요하다.
- 프로젝트가 팀 기본값에 따라 private로 생성됐으나 사용자가 Production 공개 및 Deploy Previews 비공개 설정을 저장했다. `/login`, `/manifest.webmanifest`, `/sw.js`가 200이고 manifest는 `standalone` PWA 설정을 제공한다. `/`는 비로그인 사용자를 로그인 화면으로 리다이렉트한다.
- 실제 모바일 기기에서 로그인/푸시 검수는 OTP 템플릿 설정 및 코드 배포 확인 후 수행한다. legacy `service_role` 교체도 요청한 순서대로 아직 수행하지 않았다.

## 2026-12-15 이어서 진행
- 메일 앱으로 전환하거나 PWA 화면이 다시 열려도 인증 흐름을 이어가도록 이메일과 코드 입력 단계만 `sessionStorage`에 임시 보존한다. OTP 값은 앱 상태/저장소에 기록하지 않는다.
- 코드 입력 화면에 현재 이메일, 코드 재전송, 입력 오류 시 기존 코드 보존을 추가했다. 모바일 입력 자동완성과 터치 타깃을 보강했다.
- `npm run test:e2e` 7/7, `npm run lint`, `npm run typecheck`, `npm run build` 통과. Supabase Auth config diff에서 변경 범위가 로그인 템플릿뿐임을 확인했다. `supabase config push`는 Free 프로젝트의 기본 이메일 provider가 `auth.email_templates` entitlement를 요구해 HTTP 400으로 거부됐다. 유료 플랜으로 올리지 않으며, custom SMTP는 제공자와 비용 승인 전 보류한다.
- 커밋 `e78b3bb`를 Netlify CLI로 production에 직접 배포했다. GitHub `main` push는 현재 인증 사용자 `longtou-2024`에 저장소 쓰기 권한이 없어 403으로 거부됐다. 배포 URL에서 `/login`, `/manifest.webmanifest`, `/sw.js`가 모두 HTTP 200이다.
- 숫자 OTP 메일을 받는 실기기 로그인 최종 검수는 SMTP 설정 후 가능하다.
- 사용자는 도메인 구매나 Supabase 유료 플랜보다 무료 대안을 원한다. 전용 Gmail SMTP를 소규모 시험용으로 선택했다. Supabase Free 프로젝트에서 custom SMTP 설정은 허용되며, Gmail 앱 비밀번호 생성과 Supabase SMTP 입력은 소유자가 직접 해야 한다. 로그인 OTP 템플릿 파일은 저장소에 준비되어 있다.
- 소유자가 전용 Gmail 계정과 Supabase custom SMTP 설정을 완료했다. `supabase config push`에서 Magic Link/OTP subject와 content 2개만 갱신했고, 이후 `supabase config diff`에서 update 0건을 확인했다. Invite User 템플릿은 변경하지 않았다. OTP 실제 수신은 아직 실기기에서 확인하지 않았다.
- 첫 실기기 코드 요청은 Gmail SMTP `535 5.7.8 Username and Password not accepted`로 실패했다. 초대 여부 오류가 아니라 SMTP 인증 실패였다. 이후 Supabase SMTP 자격 증명 조정 후 사용자가 로그인 성공을 확인했다. 비밀번호 값은 로그/문서에 저장하지 않는다.
- 실기기에서 OTP 메일 수신 및 코드 로그인이 성공했다. 푸시 구독·예약 이벤트 실제 수신 검수는 계속 남아 있다.
- 푸시 설정을 켠 뒤 다시 `꺼짐`으로 보인다는 보고가 있었다. `push_subscriptions`에서 테스트 계정의 구독 레코드가 없고 Postgres 로그에 `invalid regular expression: invalid repetition count(s)`가 남아 원인을 확인했다. 저장 함수의 `{20,256}` 범위가 정규식 한도를 넘어 유효한 P-256 키 검증이 실패했다. migration `20261215000100_fix_push_subscription_key_validation.sql`을 적용해 범위 검사를 `char_length`와 단순 문자 집합 검사로 분리했다. 사용자가 같은 홈 화면 PWA에서 알림 켜기를 다시 시도한 뒤 화면 성공 및 DB 구독 레코드 저장을 확인했다. 실제 푸시 수신은 테스트 예약으로 검증해야 한다.
- 사용자의 반응성 요청에 따라 경로 이동 링크와 Server Action 버튼에 즉시 대기 문구/스피너를 추가하고 `/settings`, `/me/reservations` 및 전체 경로에 로딩 화면을 넣었다. `npm run lint`, `npm run typecheck`, `npm run test:e2e` 8/8, `npm run build` 통과. `7a072ff`를 Netlify CLI로 production에 배포했으며 `/login`, `/settings`, `/me/reservations`, `/sw.js`가 HTTP 200이다.
- 원장 계정 로그아웃이 원장 홈에만 있던 문제를 해결했다. 로그아웃 버튼을 원장 관리 화면 및 내 예약/알림 설정 화면에 추가했고, `25477d3`를 Netlify CLI로 production에 배포했다. 관련 경로 HTTP 200 확인.
- 사용자가 iPhone PWA에서 `수업 예약이 확정됐어요` 푸시를 실제로 받았다고 확인했다. 예약 확정 알림의 end-to-end 실기기 검수가 완료됐으며, 해당 예약의 1시간 전 알림은 스케줄 대기 중이다.
- 사용자가 GitHub 계정 `imdanboy` 사용을 지정했다. 해당 계정으로 `70ba118..97a3728` 변경사항을 `origin/main`에 push했고, Netlify production의 Git 연동 배포가 commit `97a37285096b2eab497cf156e1e1db6de2dd1887` 기준 `ready` 상태임을 확인했다.
- 2026-12-15: Supabase API-key listing command unexpectedly emitted legacy key values even without a reveal flag; treat the legacy keys as compromised. Netlify uses the publishable key, and no service-role key was present in its environment. Updated the Edge Function to use the injected default secret API key, updated local server-side code and `.env.example` to use `SUPABASE_SECRET_KEY`, deployed `dispatch-push` version 2, and disabled the legacy anon/service_role keys through the Management API. A safe read-only probe with the new secret succeeded; `/login` returned HTTP 200 and the dispatcher rejected an invalid cron secret with HTTP 401. Push delivery itself was intentionally not tested.
- Checks after the source change: `npm run lint`, `npm run typecheck`, `npm run build`, and `git diff --check` passed. Local Deno checking was unavailable because Deno is not installed; Supabase accepted and deployed the function bundle.
- 2026-12-15: After user approval, deployed the UI/UX first pass directly to Netlify production as deploy `6b2123bae4526dd551d3dba5` (the GitHub `main` branch was not changed). `/login`, `/manifest.webmanifest`, and `/sw.js` returned HTTP 200. Netlify still has no server-side `SUPABASE_SECRET_KEY`; `prepareInviteLogin` needs that key to send invite emails, so new invite acceptance through that action remains unconfigured pending explicit approval to add the elevated secret.
- 2026-12-15: After further user feedback and redeploy approval, fixed the loading-state label, changed the week date picker to a horizontally scrollable no-wrap strip that centers the selected date, and moved app tabs to a sticky top position so Netlify's injected bottom badge does not cover them. Deployed directly to production as `6b2127204610b52d907e0c0e`; `/login`, `/manifest.webmanifest`, and `/sw.js` returned HTTP 200. GitHub `main` remains unchanged.
- 2026-12-15 credit review: Netlify API shows 10 successful `production` deploys for `yuyue` from 2026-12-14 through 2026-12-15 in the 2026-12-14—2027-01-13 billing cycle. At 15 credits each, these account for 150 credits (half of the 300-credit Free allowance). This includes two docs-only Git-backed production deploys and repeated direct production deploys for incremental UI changes. Local `npm run build` does not incur Netlify credits; deploy previews/branch deploys have no 15-credit production-deploy charge. The remaining team-level usage, if the email reports more than 150, must be checked in Netlify **Usage & billing → Credit usage breakdown / Account usage insights**. Batch changes and use local/preview review before the next production deploy; Free is a hard limit with no auto-recharge.

## 완료 기준
- 학생이 HTTPS 호스트에서 PWA를 설치하고 로그인할 수 있다.
- 학생이 모바일 기기에서 푸시를 명시적으로 허용·해제할 수 있다.
- 확정·취소 및 설정된 리마인더 알림이 테스트 예약에서 실제 도착한다.
- 비밀 키를 저장소/대화에 노출하지 않고, 테스트 후 legacy key 교체가 끝난다.

## 다음 세션 시작
먼저 `STATE.md`와 이 task note를 읽는다. CLI는 이미 기존 Supabase 프로젝트에 연결돼 있으므로 `supabase link`나 migration repair를 반복하지 않는다. 호스팅은 Netlify Free로 결정됐으며, Free 한도를 넘기 위한 결제/업그레이드는 사용자 확인 없이 진행하지 않는다.
