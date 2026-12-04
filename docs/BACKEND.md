# Backend: oddiy tilda qoʻllanma

> English summary: the backend is the Next.js server code (already in this
> repository and deployed with the site) plus a Supabase project (PostgreSQL
> database with row-level security, Auth and a private file bucket). To connect
> it: create a Supabase project, run `supabase/setup.sql` once in the SQL
> Editor, put three variables in Vercel, make your account the lecturer, then
> run **Settings → Backend check** or `npm run backend:check`.

## 1. Backend nimadan iborat?

Saytning “orqa tomoni” ikki qismdan iborat:

| Qism | Nima qiladi | Qayerda |
|---|---|---|
| **Server kodi** | Kirishni tekshiradi, rollarni (oʻqituvchi / talaba) ajratadi, fayllarni server tomonda tekshiradi, baholarni saqlaydi, mini-testlarni boshqaradi, hisobotlar va yuklab olishlarni beradi | Shu repozitoriyada (`src/app/actions`, `src/app/api`, `src/lib`). Sayt bilan birga Vercel’da ishlaydi. **Tayyor.** |
| **Supabase** | Maʼlumotlar bazasi (PostgreSQL), foydalanuvchilar va parollar (Auth), yopiq fayl ombori (Storage) | supabase.com dagi sizning loyihangiz. **Siz yaratasiz** (quyidagi qadamlar). |

Supabase ulanmaguncha sayt **demo rejimda** ishlaydi: maʼlumotlar xayoliy va
vaqtinchalik, server qayta ishga tushganda yoʻqolishi mumkin. Demo rejim
haqiqiy talabalar uchun emas.

Server kodida nimalar bor:

- `src/app/actions/*` — formalar va tugmalar chaqiradigan server amallari (talaba,
  guruh, topshiriq, baholash, mini-test, sozlamalar).
- `src/app/api/files/[id]` va `api/materials/[id]` — fayllarni faqat ruxsati bor
  foydalanuvchiga beradi (qisqa muddatli imzolangan havola orqali).
- `src/app/api/reports` — CSV hisobotlar (faqat oʻqituvchi).
- `src/app/api/tests/[id]/…` — savollar bazasini import qilish va natijalarni eksport qilish.
- `src/app/api/health` — sayt holati (`/api/health`).
- `src/app/auth/callback` — Google orqali kirishdan keyingi qaytish.

## 2. Ulash: qadamma-qadam

### 1-qadam. Supabase loyihasini yarating

1. <https://supabase.com> → **New project**.
2. Nomi: masalan `codecourt`. **Database password** ni xavfsiz joyga yozib qoʻying.
3. Region: universitetingiz talablariga mos (masalan Yevropa — Frankfurt).
4. Reja: sinab koʻrish uchun **Free**, haqiqiy darslar uchun **Pro** (Free
   loyiha bir hafta ishlatilmasa toʻxtatib qoʻyiladi; narxni supabase.com/pricing
   sahifasida tekshiring).

### 2-qadam. Bazani bitta fayl bilan yarating

1. Supabase → loyihangiz → **SQL Editor** → **New query**.
2. Repozitoriyadagi [`supabase/setup.sql`](../supabase/setup.sql) faylini oching,
   **butun** matnini nusxalab joylang va **Run** ni bosing.
3. “Success. No rows returned” chiqishi kerak.

Bu fayl hamma jadvallarni, kirish qoidalarini (RLS: talaba faqat oʻzini
koʻradi), yopiq `academic-files` fayl omborini, oltita fanni va mini-test
jadvallarini yaratadi. Hammasi bitta tranzaksiyada: xato boʻlsa, hech narsa
oʻzgarmaydi. **Faqat yangi, boʻsh loyihada** ishga tushiring.

### 3-qadam. Kirish sozlamalari

1. **Authentication → Sign In / Providers → Email**: yoqilgan qolsin.
2. **Allow new users to sign up** ni **oʻchiring** (hisoblarni oʻqituvchi yoki
   administrator yaratadi).
3. **Authentication → URL Configuration → Site URL**: saytingiz manzili
   (masalan `https://legaledu-manager-cfrt.vercel.app`).

### 4-qadam. Kalitlarni oling

**Project Settings → API** (yoki **API Keys**):

| Supabase’da | Vercel’dagi nomi | Izoh |
|---|---|---|
| Project URL | `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| anon / publishable key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ochiq kalit, brauzerga borishi mumkin |
| service_role / secret key | `SUPABASE_SERVICE_ROLE_KEY` | **Maxfiy!** Faqat serverda. Hech qachon `NEXT_PUBLIC_` bilan boshlanmasin, hech kimga yubormang |

### 5-qadam. Vercel’ga qoʻshing

1. Vercel → loyihangiz → **Settings → Environment Variables**.
2. Yuqoridagi uchta oʻzgaruvchini qoʻshing (Production va Preview uchun).
3. **Deployments** → oxirgi deploy → **⋯ → Redeploy**.
4. Agar asosiy manzil eski versiyani koʻrsatsa: oxirgi deploy → **⋯ → Promote to Production**.

Shundan keyin sayt avtomatik Supabase rejimiga oʻtadi (Sozlamalar → Tizim
holati: “Supabase”).

### 6-qadam. Oʻzingizni oʻqituvchi qiling

1. Supabase → **Authentication → Users → Add user** → emailingiz va kuchli parol,
   **Auto Confirm User** belgilansin.
2. **SQL Editor** da (emailni oʻzingiznikiga almashtiring):

```sql
update public.profiles set role = 'lecturer', full_name = 'Ismingiz Familiyangiz'
where email = 'sizning.pochtangiz@universitet.uz';
```

Yangi foydalanuvchilar har doim “talaba” boʻlib yaratiladi; rolni faqat SQL
yoki administrator oʻzgartira oladi.

### 7-qadam. Tekshiring

Ikki yoʻl bor (ikkalasi ham kalitlarni koʻrsatmaydi):

- **Saytda:** oʻqituvchi sifatida kiring → **Sozlamalar → Backend tekshiruvi →
  Backendni tekshirish**.
- **Kompyuterda:** `.env.local` faylida uchta oʻzgaruvchi boʻlsa,
  `npm run backend:check` (inglizcha: `npm run backend:check -- --en`).

Nimalar tekshiriladi va muammo boʻlsa nima qilish kerak:

| Tekshiruv | “Muammo” boʻlsa |
|---|---|
| Supabase manzili | `NEXT_PUBLIC_SUPABASE_URL` notoʻgʻri yoki boʻsh |
| Ochiq (anon) kalit | Boʻsh, yoki bu yerga **maxfiy** kalit qoʻyilgan (xavfli — darhol almashtiring) |
| Maxfiy kalit | Boʻsh (mini-testlar ishlamaydi) yoki adashib ochiq kalit qoʻyilgan |
| Kirish xizmati | Manzil/kalit xato yoki loyiha toʻxtatilgan (paused) |
| Begona foydalanuvchilar bloklangan | `setup.sql` ishga tushirilmagan, yoki kirish qoidalari qoʻllanmagan |
| Jadvallar | `setup.sql` ishga tushirilmagan (yetishmayotgan jadvallar nomi koʻrsatiladi) |
| Fanlar | Ogohlantirish: fanlar yoʻq (ilovada qoʻshish mumkin) |
| Oʻqituvchi hisobi | 6-qadam bajarilmagan |
| Yopiq fayl ombori | Ombor yoʻq yoki **ochiq (public)** — ochiq boʻlishi mumkin emas |
| Mini-testlar | 0005-migratsiya yoʻq |

### 8-qadam (ixtiyoriy). Google orqali kirish

[GOOGLE-SIGN-IN.md](GOOGLE-SIGN-IN.md) ga qarang.

## 3. Xavfsizlik qoidalari (qisqa)

- Maxfiy kalit (`SUPABASE_SERVICE_ROLE_KEY`) faqat Vercel sozlamalarida turadi;
  kodga, chatga, GitHub’ga yozilmaydi. Tasodifan oshkor boʻlsa, Supabase’da
  yangisini yarating.
- Fayl ombori yopiq: fayllar faqat ruxsati bor foydalanuvchiga qisqa
  muddatli havola orqali beriladi.
- Talaba boshqa talabalarning baholari, ishlari va test savollarini koʻra
  olmaydi (bazadagi RLS qoidalari va server tekshiruvi).
- Yuklangan fayllar serverda tekshiriladi (turi, hajmi, nomi).

## 4. Keyinchalik yangi migratsiya qoʻshilsa

- Ishlab turgan loyihada `setup.sql` ni **qayta ishga tushirmang**: faqat yangi
  `supabase/migrations/…` faylini SQL Editor’da ishga tushiring (yoki
  `npx supabase db push`).
- **Debatlar va taqdimot havolalari (2026-dekabr):** agar bazangiz bu
  yangilanishdan oldin yaratilgan boʻlsa, SQL Editor’da faqat
  `supabase/migrations/20261204000006_links_debates.sql` faylini bir marta
  ishga tushiring. U `submission_links` va beshta debat jadvalini RLS
  qoidalari bilan yaratadi. Yangi loyiha uchun `setup.sql` da bu allaqachon bor.
- Talabalar debatda kursdoshlari ismini (“Aziza T.”) va yopilgandan keyin
  ovozlar natijasini koʻrishi uchun serverda `SUPABASE_SERVICE_ROLE_KEY`
  oʻrnatilgan boʻlishi kerak (mini-testlar uchun ham shu kalit kerak). Kalit
  boʻlmasa, talaba debatni koʻradi va qatnashadi, lekin ismlar va natijalar
  oʻrniga izoh chiqadi.

## 4a. AI yordamchini yoqish (ixtiyoriy)

1. https://console.anthropic.com da API kalit oling (yoki Google AI Studio’da
   Gemini kaliti).
2. Vercel → Settings → Environment Variables boʻlimiga `ANTHROPIC_API_KEY`
   (yoki `GEMINI_API_KEY`) ni qoʻshing va qayta deploy qiling. Kalitni kodga,
   GitHub’ga yoki chatga **yozmang**.
3. Ixtiyoriy sozlamalar: `AI_ASSISTANT_FOR_STUDENTS=false` — talabalar uchun
   oʻchirish (masalan, imtihon haftasida); `AI_ASSISTANT_DAILY_LIMIT=40` —
   bir foydalanuvchi uchun kunlik savollar soni; `AI_ASSISTANT_PROVIDER=gemini`
   — ikkala kalit boʻlsa, Gemini’ni tanlash.
4. Kalit boʻlmasa, sahifa buni ochiq aytadi va soxta javob bermaydi.
- Dasturchi uchun: yangi migratsiyadan keyin `npm run db:bundle` — u
  `setup.sql` ni yangilaydi (test buni tekshiradi).

## 5. Nimalar sinovdan oʻtgan, nimalar yoʻq

- `supabase/setup.sql` PostgreSQL 16 da Supabase’ning `auth` va `storage`
  qismlari oʻrnini bosuvchi stublar bilan avtomatik testlarda ishga
  tushiriladi (`tests/db/schema-rls.test.ts`).
- Backend tekshiruvi Supabase API’sini taqlid qiluvchi testlar bilan
  sinalgan (`tests/backend.test.ts`).
- Bu fayl **haqiqiy** Supabase loyihasida hali ishga tushirilmagan: avval
  sinov loyihasida sinab koʻring, keyin 7-qadamdagi tekshiruvni bajaring.
