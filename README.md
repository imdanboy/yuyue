# yuyue

초대 기반 중국어 교습 예약 앱. 학생이 희망 날짜와 60분 수업 시작 시각을 신청하고 선생님이 승인하는 흐름, 운영시간 설정, 예약/취소, PWA 푸시 알림을 제공합니다. 푸시 발송을 사용하려면 아래 Supabase 함수와 스케줄 설정이 추가로 필요합니다.

## 로컬 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. `npm run build`로 프로덕션 빌드를 확인할 수 있습니다.

## 호스팅

앱은 Netlify Free의 HTTPS 주소 [yuyue-imdanboy.netlify.app](https://yuyue-imdanboy.netlify.app)에 배포되어 있습니다. Free는 매 결제 주기마다 300 크레딧을 받는 $0 플랜이며 자동 충전은 없습니다. 한도를 쓰면 사이트가 다음 주기까지 일시 중지됩니다. 상업 프로젝트 사용도 [Netlify 안내](https://www.netlify.com/blog/introducing-netlify-free-plan/)에서 허용한다고 명시합니다. 배포·Auth 설정 및 모바일 검수 기록은 [`docs/task/20261214-mobile-hosting.md`](docs/task/20261214-mobile-hosting.md)를 참고하세요.

## 자동 스모크 테스트

Playwright의 Chromium 테스트는 PWA manifest·서비스 워커·로그인 가드와 잘못된 푸시 구독 요청을 검증합니다.

```bash
npx playwright install chromium
npm run test:e2e
```

실제 예약 흐름과 푸시 도착까지 자동 검증하려면 staging 학생 계정과 별도 브라우저 인증 세션/기기를 추가로 구성해야 합니다. 인증 상태 파일과 실제 계정 비밀번호는 저장소에 넣지 마세요.

## 로컬 일정 검수용 데이터

운영 DB와 분리된 로컬 Supabase에서만 가상 학생 5명, 검수용 선생님 1명, 날짜별 확정 수업 데이터를 만듭니다. Docker Desktop이 실행 중이어야 하며, `scripts/seed-review-fixtures.mjs`는 URL이 localhost가 아니면 실행을 거부합니다. 사용자 비밀번호는 출력하거나 저장하지 않고, 로컬 이메일 OTP는 Mailpit에서 확인합니다.

```bash
npx --yes supabase start
eval "$(npx --yes supabase status -o env)"
NEXT_PUBLIC_SUPABASE_URL="$API_URL" SUPABASE_SECRET_KEY="$SECRET_KEY" npm run seed:review
```

로컬 앱도 별도 Next 빌드 디렉터리를 사용해 실행합니다.

```bash
eval "$(npx --yes supabase status -o env)"
NEXT_PUBLIC_SUPABASE_URL="$API_URL" \
NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" \
SUPABASE_SECRET_KEY="$SECRET_KEY" \
NEXT_PUBLIC_APP_URL="http://127.0.0.1:3211" \
YUYUE_NEXT_DIST_DIR=".next-review" \
npm run dev -- --hostname 127.0.0.1 --port 3211
```

현재 프로젝트의 로컬 검수 앱은 `http://127.0.0.1:3211`, OTP 받은편지함은 `http://127.0.0.1:54324`입니다. seed 계정은 `review-student-01@example.test`–`review-student-05@example.test`와 `review-teacher@example.test`이며, OTP는 Mailpit에서 읽어 로그인합니다. 처음 세 학생에게는 가상의 나이·비민감 메모도 들어 있습니다. 반복 실행 시 기존 검수 slot/booking은 재사용하고 다른 slot과 충돌하는 시각은 건너뜁니다. 로컬 계정과 데이터는 운영 서비스에 동기화되지 않습니다.

## Supabase 설정

1. `.env.example`을 `.env.local`로 복사하고 Supabase URL, anon key, `SUPABASE_SECRET_KEY`를 입력합니다. 푸시를 사용할 때는 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`도 설정합니다. `NEXT_PUBLIC_` 변수는 빌드 시 포함되므로 배포 빌드 전에 설정합니다. Secret key는 서버 전용이므로 절대 `NEXT_PUBLIC_` 접두사를 붙이거나 브라우저 코드에서 사용하지 않습니다.
2. Supabase Auth에서 이메일 로그인을 켜고 **새 사용자 공개 가입을 비활성화**합니다. 이메일 확인을 켜고, Site URL을 `http://localhost:3000`으로 지정합니다. Auth URL Configuration의 허용 redirect URL에 `http://localhost:3000/auth/callback`을 등록합니다.
3. 기본 **Invite user** 템플릿의 `{{ .ConfirmationURL }}`을 유지합니다. 초대 완료 후 Supabase가 콜백 URL의 fragment로 돌려주는 세션을 앱이 처리합니다. 별도 템플릿 편집이나 custom SMTP는 코드상 필수가 아닙니다.
4. CLI로 프로젝트를 연결한 뒤 `supabase db push --remote`로 `supabase/migrations/`의 migration을 적용합니다. 이미 SQL Editor에서 수동 적용한 프로젝트는 기존 migration 이력을 먼저 `supabase migration repair`로 맞춰야 하며, 확인 없이 `db push`하지 마세요.
    - 예약 방식 전환 `20261227000100_student_time_requests.sql`, 익명 일정 조회 `20261229000100_student_public_schedule.sql`, 수강생 정보 `20261229000200_student_management_details.sql`은 로컬 검수 DB에만 적용되어 있으며 원격 DB에는 적용되지 않았습니다. 예약 방식 migration은 기존 공개 슬롯을 닫고 예전 슬롯 생성/예약 RPC 권한을 회수하므로, 전체 변경 검토와 별도 사용자 승인 전에는 원격에 적용하지 마세요.
5. 선생님 Auth 사용자를 Supabase에서 수동으로 만든 뒤 프로필을 시드합니다. `ADMIN_EMAIL`은 실제 선생님 이메일로 바꿉니다.

   ```sql
    insert into public.profiles (id, email, role, status, name)
    select id, lower(email), 'admin', 'active', '선생님'
   from auth.users
   where email = lower('ADMIN_EMAIL')
   on conflict (id) do update set role = 'admin', status = 'active';
   ```

6. `.env.local`에 `YUYUE_ADMIN_USER_ID`를 원장 Auth user UUID로 추가하고 초대 링크를 발급합니다.

   ```bash
    npm run invite:create -- "학생 이름" student@example.com 7
   ```

    이름과 이메일이 필요하며, 만료 일수는 1~90일입니다. 초대는 입력한 이메일에 연결됩니다. 출력된 초대 URL은 해당 수강생에게 안전하게 전달하세요. 코드는 DB에 해시로만 저장됩니다. 주소나 이름을 잘못 입력했다면 새 링크를 발급하세요.

초대 수락은 Supabase Admin Invite 이메일 링크를 사용하고, 기존 수강생 로그인은 이메일의 8자리 코드를 앱 안에 입력하는 방식입니다. 로그인 이메일 템플릿은 `{{ .Token }}`을 포함하도록 설정해야 합니다. Supabase 기본 이메일 발송은 프로젝트 조직 멤버 이메일로 제한되므로 외부 학생 주소로 테스트하려면 SMTP 설정이 필요합니다. 발송 한도도 있으니 실제 서비스 전에는 SMTP와 전체 흐름을 확인하세요.

## PWA 및 푸시 알림 운영 설정

푸시 알림은 사용자 동의 후 해당 기기에 구독을 저장합니다. 브라우저 권한을 묻기 전에 사용자가 `/settings`에서 직접 알림 켜기를 눌러야 합니다. 구독 데이터는 RLS로 일반 사용자에게 노출되지 않으며 `SUPABASE_SECRET_KEY`는 서버 발송에만 사용합니다.

1. VAPID 키를 생성합니다. 예를 들어 `npx web-push generate-vapid-keys`를 실행합니다. 공개 키만 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`에 설정하고, 개인 키는 앱 환경변수나 저장소에 넣지 않습니다.
2. Supabase Edge Function에 VAPID 값과 긴 임의 `PUSH_CRON_SECRET`을 설정하고 배포합니다.

   ```bash
   supabase secrets set \
     VAPID_PUBLIC_KEY='...' \
     VAPID_PRIVATE_KEY='...' \
     VAPID_SUBJECT='https://github.com/imdanboy/yuyue' \
     PUSH_CRON_SECRET='...'
   supabase functions deploy dispatch-push --no-verify-jwt
   ```

   Function은 `x-cron-secret`을 검증합니다. 현재 배포는 GitHub 저장소 URL을 VAPID 연락처 URI로 사용하며, 실제 서비스 연락처/도메인이 정해지면 교체할 수 있습니다. 배포에는 Supabase CLI 로그인과 프로젝트 연결이 필요합니다.
3. Migration `20261214000200_push_cron_extensions.sql`이 `pg_cron`과 `pg_net`을 활성화합니다. Vault에 같은 Cron secret을 `yuyue_push_cron_secret` 이름으로 안전하게 저장한 뒤 분당 실행을 등록합니다. 프로젝트 URL과 비밀값을 저장소에 기록하지 마세요.

   ```sql
   select vault.create_secret('<PUSH_CRON_SECRET>', 'yuyue_push_cron_secret');

   select cron.schedule(
     'yuyue-push-dispatch-every-minute',
     '* * * * *',
     $job$
       select net.http_post(
         url := 'https://<PROJECT_REF>.supabase.co/functions/v1/dispatch-push',
         headers := jsonb_build_object(
           'Content-Type', 'application/json',
           'x-cron-secret',
           (select decrypted_secret
            from vault.decrypted_secrets
            where name = 'yuyue_push_cron_secret')
         ),
         body := '{}'::jsonb
       );
     $job$
   );
   ```

4. Next.js를 HTTPS로 제공하고 VAPID 공개 키를 포함해 다시 빌드합니다. iPhone/iPad에서는 iOS 16.4 이상에서 홈 화면에 추가한 앱에서 알림을 켜야 합니다.

서비스 워커는 예약 데이터나 페이지를 캐시하지 않습니다. 오프라인 사용은 지원하지 않으며, 푸시 전송은 Cron 주기에 따라 최대 약 1분 지연될 수 있습니다.

## 현재 범위

- `/login`: 기존 활성 수강생에게 일회용 이메일 로그인 코드 발송 및 앱 내 검증
- `/invite/:code`: 유효한 초대 코드로 이메일 인증 후 계정 활성화
- `/`: 역할별 기본 화면으로 이동 (학생 `/me/reservations`, 선생님 `/admin`)
- `/me/reservations`: 학생 주/월 수업 달력, 익명 확정 수업 시간, 날짜별 단건 신청, 본인 신청/예약 관리
- `/me/reservations/list`: 본인 대기 신청, 예약 리스트와 취소/철회
- `/request`: 이번 달 같은 요일·시각 일괄 신청
- `/admin`: 신청순 요청 검토, 개별/그룹 승인·거절, 주/월 예약 달력
- `/admin/classes`: 전체 예약 수업 리스트와 승인/취소
- `/admin/slots`: 요일별 운영시간 및 날짜별 예외
- `/admin/students`: 이름·이메일 필수 초대, 수강생 정보와 선생님 전용 선택 나이/메모 관리, 학생 정지
- `/settings`: 학생 기기별 웹 푸시 알림 구독/해제
- 초대, 프로필, 슬롯, 예약, 푸시 구독은 Supabase 권한/RLS 및 서버 함수로 보호

수업 가능 기본시간은 migration에서 월–토 09:00–20:00, 일요일 휴무로 설정됩니다. 선생님은 앱의 `/admin/slots`에서 요일별 기본시간과 날짜별 예외를 수정합니다. 학생 신청은 60분 전체가 운영시간 안에 포함되어야 합니다.
