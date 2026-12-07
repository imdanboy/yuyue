# yuyue

초대 기반 중국어 교습 예약 PWA. 초대 기반 이메일 로그인/접근 제어와 주간 슬롯 조회가 구현되어 있습니다. 예약 및 원장용 슬롯 관리 화면은 아직 구현되지 않았습니다.

## 로컬 실행

```bash
npm install
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. `npm run build`로 프로덕션 빌드를 확인할 수 있습니다.

## Supabase 설정

1. `.env.example`을 `.env.local`로 복사하고 Supabase URL, anon key, service-role key를 입력합니다. `NEXT_PUBLIC_` 변수는 빌드 시 포함되므로 배포 빌드 전에 설정합니다. service-role key는 서버 전용이므로 절대 `NEXT_PUBLIC_` 접두사를 붙이거나 브라우저 코드에서 사용하지 않습니다.
2. Supabase Auth에서 이메일 로그인을 켜고 **새 사용자 공개 가입을 비활성화**합니다. 이메일 확인을 켜고, Site URL을 `http://localhost:3000`으로 지정합니다. Auth URL Configuration의 허용 redirect URL에 `http://localhost:3000/auth/callback`을 등록합니다.
3. 기본 **Invite user** 템플릿의 `{{ .ConfirmationURL }}`을 유지합니다. 초대 완료 후 Supabase가 콜백 URL의 fragment로 돌려주는 세션을 앱이 처리합니다. 별도 템플릿 편집이나 custom SMTP는 코드상 필수가 아닙니다.
4. `supabase/migrations/` 안의 SQL migration을 파일명 순서대로 Supabase 프로젝트에 적용합니다.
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

초대 수락은 Supabase Admin Invite 이메일을 사용하며, 기존 수강생 로그인은 PKCE 매직링크를 사용합니다. Supabase 기본 이메일 발송은 프로젝트 조직 멤버 이메일로 제한되므로 외부 학생 주소로 테스트하려면 SMTP 설정이 필요합니다. 발송 한도도 있으니 실제 서비스 전에는 SMTP와 전체 흐름을 확인하세요.

## 현재 범위

- `/login`: 기존 활성 수강생에게 이메일 로그인 링크 발송
- `/invite/:code`: 유효한 초대 코드로 이메일 인증 후 계정 활성화
- `/`: 활성 프로필만 접근 가능. 한국 시간 기준 주간 조회에서 공개된 미래 슬롯 표시
- 슬롯 조회는 `active` 프로필에만 허용되며, 비공개/마감 슬롯은 RLS에서 차단
- 슬롯은 아직 예약할 수 없습니다. 예약/취소와 원장용 슬롯 관리 기능은 후속 범위
- 초대 상태, 프로필, 슬롯 조회는 Supabase Postgres RLS로 보호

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
