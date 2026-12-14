# yuyue

초대 기반 중국어 교습 예약 앱. 초대 기반 이메일 로그인, 슬롯 조회, 예약/취소, 원장 관리와 PWA 푸시 알림 기능이 구현되어 있습니다. 푸시 발송을 사용하려면 아래 Supabase 함수와 스케줄 설정이 추가로 필요합니다.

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

## Supabase 설정

1. `.env.example`을 `.env.local`로 복사하고 Supabase URL, anon key, service-role key를 입력합니다. 푸시를 사용할 때는 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`도 설정합니다. `NEXT_PUBLIC_` 변수는 빌드 시 포함되므로 배포 빌드 전에 설정합니다. service-role key는 서버 전용이므로 절대 `NEXT_PUBLIC_` 접두사를 붙이거나 브라우저 코드에서 사용하지 않습니다.
2. Supabase Auth에서 이메일 로그인을 켜고 **새 사용자 공개 가입을 비활성화**합니다. 이메일 확인을 켜고, Site URL을 `http://localhost:3000`으로 지정합니다. Auth URL Configuration의 허용 redirect URL에 `http://localhost:3000/auth/callback`을 등록합니다.
3. 기본 **Invite user** 템플릿의 `{{ .ConfirmationURL }}`을 유지합니다. 초대 완료 후 Supabase가 콜백 URL의 fragment로 돌려주는 세션을 앱이 처리합니다. 별도 템플릿 편집이나 custom SMTP는 코드상 필수가 아닙니다.
4. CLI로 프로젝트를 연결한 뒤 `supabase db push --remote`로 `supabase/migrations/`의 migration을 적용합니다. 이미 SQL Editor에서 수동 적용한 프로젝트는 기존 migration 이력을 먼저 `supabase migration repair`로 맞춰야 하며, 확인 없이 `db push`하지 마세요.
5. 원장 Auth 사용자를 Supabase에서 수동으로 만든 뒤 프로필을 시드합니다. `ADMIN_EMAIL`은 실제 원장 이메일로 바꿉니다.

   ```sql
   insert into public.profiles (id, role, status, name)
   select id, 'admin', 'active', '원장'
   from auth.users
   where email = lower('ADMIN_EMAIL')
   on conflict (id) do update set role = 'admin', status = 'active';
   ```

6. `.env.local`에 `YUYUE_ADMIN_USER_ID`를 원장 Auth user UUID로 추가하고 초대 링크를 발급합니다.

   ```bash
   npm run invite:create -- student@example.com 7
   ```

   이메일은 선택 사항이고, 만료 일수는 1~90일입니다. 출력된 초대 URL은 해당 수강생에게 안전하게 전달하세요. 코드는 DB에 해시로만 저장됩니다. 이메일을 지정하지 않으면 첫 유효 요청의 이메일 주소에 초대가 예약됩니다. 주소를 잘못 입력했다면 새 링크를 발급하세요.

초대 수락은 Supabase Admin Invite 이메일 링크를 사용하고, 기존 수강생 로그인은 이메일의 8자리 코드를 앱 안에 입력하는 방식입니다. 로그인 이메일 템플릿은 `{{ .Token }}`을 포함하도록 설정해야 합니다. Supabase 기본 이메일 발송은 프로젝트 조직 멤버 이메일로 제한되므로 외부 학생 주소로 테스트하려면 SMTP 설정이 필요합니다. 발송 한도도 있으니 실제 서비스 전에는 SMTP와 전체 흐름을 확인하세요.

## PWA 및 푸시 알림 운영 설정

푸시 알림은 사용자 동의 후 해당 기기에 구독을 저장합니다. 브라우저 권한을 묻기 전에 사용자가 `/settings`에서 직접 알림 켜기를 눌러야 합니다. 구독 데이터는 RLS로 일반 사용자에게 노출되지 않으며 service role만 발송에 사용합니다.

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
- `/`: 활성 프로필만 접근 가능. 한국 시간 기준 주간 조회, 슬롯 예약, 예약 가능 인원 표시
- `/me/reservations`: 예약 확인 및 정책에 따른 학생 취소
- `/admin`, `/admin/slots`, `/admin/students`: 슬롯·예약 관리, 초대 발급, 학생 정지
- `/settings`: 학생 기기별 웹 푸시 알림 구독/해제
- 초대, 프로필, 슬롯, 예약, 푸시 구독은 Supabase 권한/RLS 및 서버 함수로 보호

슬롯 데이터를 시험하려면 원장 프로필 ID를 사용해 Supabase SQL Editor에서 슬롯 레코드를 추가하세요. 예:

```sql
insert into public.slots (created_by, starts_at, duration_min, capacity, approval_mode, note)
values (
  'ADMIN_PROFILE_UUID',
  '2026-12-15 10:00:00+09',
  60,
  1,
  'instant',
  '체험 수업'
);
```
