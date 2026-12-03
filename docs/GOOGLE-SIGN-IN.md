# Google orqali kirish / Sign in with Google

Google sign-in uses **Supabase Auth** (OAuth 2.0 with PKCE). The app itself
never sees a Google password and stores no Google tokens. In demo mode the
Google button opens a clearly labelled **simulation**: nothing is sent to Google.

---

## Oʻzbekcha: bosqichma-bosqich sozlash

Menyu nomlari Google va Supabase interfeysida biroz farq qilishi mumkin.

### 1. Google Cloud: OAuth mijozini yaratish
1. <https://console.cloud.google.com> → yangi loyiha yarating (masalan, `legaledu`).
2. **Google Auth Platform → Branding** (yoki *OAuth consent screen*): ilova nomi,
   yordam pochtasi. **Audience** boʻlimida *External* turini tanlang. Agar
   universitetingizda Google Workspace boʻlsa, *Internal* turini tanlash mumkin:
   shunda faqat universitet akkauntlari kira oladi.
3. **Clients → Create client → Web application**:
   - *Authorized JavaScript origins*: saytingiz manzili, masalan
     `https://legaledu-manager.vercel.app`
   - *Authorized redirect URIs*: `https://<PROJECT-REF>.supabase.co/auth/v1/callback`
     (aniq manzil Supabase'dagi Google sozlamasida koʻrsatiladi)
4. **Client ID** va **Client secret** ni nusxalab oling. Secret'ni hech kimga
   yubormang va GitHub'ga joylamang.

### 2. Supabase: Google provayderini yoqish
1. Supabase → loyihangiz → **Authentication → Sign In / Providers → Google** →
   *Enable*. Client ID va Client secret ni kiriting → *Save*.
2. **Authentication → URL Configuration**:
   - *Site URL*: `https://legaledu-manager.vercel.app` (oʻz manzilingiz)
   - *Redirect URLs*: `https://legaledu-manager.vercel.app/auth/callback`
3. SQL Editor'da `supabase/migrations/20261203000005_mini_tests_integrity_google.sql`
   faylini ishga tushiring (agar hali ishga tushirilmagan boʻlsa).

### 3. Hosting (Vercel) sozlamalari
**Settings → Environment Variables** boʻlimiga quyidagilarni qoʻshing va qayta deploy qiling:

| Nomi | Qiymati |
| --- | --- |
| `AUTH_GOOGLE_ENABLED` | `true` |
| `SITE_URL` | `https://legaledu-manager.vercel.app` |
| `ALLOWED_EMAIL_DOMAINS` | masalan `tsul.uz` (vergul bilan bir nechta; boʻsh qolsa, har qanday pochta) |
| `AUTH_PASSWORD_LOGIN` | `false`: faqat Google orqali kirish (ixtiyoriy) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → *service_role / secret* (mini-testlar uchun; faqat serverda) |

### 4. Talabalar qanday kiradi
- Har bir talaba yozuvida (**Talabalar** sahifasi) talabaning **universitet
  pochtasi** boʻlishi shart.
- Talaba **Google orqali kirish** tugmasini bosadi. Birinchi kirishda tizim uni
  pochtasi mos keladigan talaba yozuviga avtomatik bogʻlaydi. Buning uchun pochta
  Google tomonidan tasdiqlangan boʻlishi kerak.
- Quyidagi akkauntlar tizimga kiritilmaydi:
  - domeni ruxsat etilmagan pochta;
  - hech bir talaba yozuviga mos kelmaydigan pochta.

### 5. Oʻqituvchi (xodim) akkaunti
Google orqali birinchi marta kirgan har qanday akkaunt avval *talaba* roli bilan
yaratiladi; bu xavfsizlik uchun. Oʻqituvchi uchun:
1. Bir marta Google orqali kiring. «Talaba yozuvi topilmadi» xabari chiqadi, bu normal holat.
2. Supabase SQL Editor'da rolni oʻzgartiring:
   ```sql
   update public.profiles set role = 'lecturer' where email = 'sizning.pochtangiz@universitet.uz';
   ```
3. Qayta Google orqali kiring.

---

## English: setup

1. **Google Cloud Console** → create a project.
   - *Google Auth Platform*: set Branding and Audience (External, or Internal for Workspace-only).
   - *Clients → Create client → Web application*:
     - authorized JavaScript origin: your site URL
     - authorized redirect URI: `https://<PROJECT-REF>.supabase.co/auth/v1/callback`
   - Keep the client secret private.
2. **Supabase**:
   - *Authentication → Sign In / Providers → Google*: enable it and paste the client ID and secret.
   - *Authentication → URL Configuration*: Site URL = your site; add `https://<your-site>/auth/callback` to Redirect URLs.
   - Run migration `20261203000005_mini_tests_integrity_google.sql`.
3. **Hosting environment variables**:
   - `AUTH_GOOGLE_ENABLED=true`
   - `SITE_URL=https://<your-site>`
   - optional `ALLOWED_EMAIL_DOMAINS=uni.uz, student.uni.uz`
   - optional `AUTH_PASSWORD_LOGIN=false` (Google only)
   - `SUPABASE_SERVICE_ROLE_KEY` (server only; needed by the mini-test engine)
   - Then redeploy.
4. **Students:** each student record needs the student's institutional email.
   - On the first Google sign-in, `public.link_my_student()` links the account to the record with the same **verified** email.
   - Unknown emails and disallowed domains are signed out again with a clear message.
   - The domain list is enforced on the server. Google's `hd` hint only pre-filters the account chooser.
5. **Staff:** a new Google account always starts with the *student* role.
   - Sign in once, then promote the account in SQL: `update public.profiles set role = 'lecturer' where email = '…';`
   - Sign in again.
   - Staff accounts are not subject to the student domain list.

**How it works:**
1. `/login` → server action `googleSignInAction`
2. Supabase `signInWithOAuth` (PKCE verifier kept in an httpOnly cookie) → Google
3. → Supabase → `/auth/callback`
4. → `exchangeCodeForSession`, then the domain check and `link_my_student()`
5. → redirect to `/my` or `/dashboard`

The callback accepts no redirect parameter, so it cannot be used as an open redirect.

**Check:** `GET /api/health` reports `auth.google`, `auth.password` and
`auth.domainRestricted` (booleans only). **Settings → System status** shows the same for staff.
