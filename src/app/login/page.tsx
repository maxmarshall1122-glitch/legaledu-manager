import { redirect } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { LanguageSwitcher } from "@/components/app-shell";
import { BrandMark, Skyline } from "@/components/art/brand";
import { starPoints } from "@/components/art/geometry";
import { SubjectEmblem } from "@/components/art/subject-art";
import { Card } from "@/components/ui";
import { DEMO_PASSWORD, getLocale, getSessionUser } from "@/lib/auth/server";
import { appMode, authConfig } from "@/lib/config";
import { DEMO_ACCOUNTS } from "@/lib/demo/seed";
import { DEFAULT_SUBJECTS } from "@/lib/demo/subjects";
import { subjectTheme } from "@/lib/subject-theme";
import { makeT } from "@/i18n";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

/** Only these message keys may be shown from the ?error= parameter (no reflected text). */
const LOGIN_ERRORS = new Set([
  "auth.googleFailed",
  "auth.googleNotConfigured",
  "auth.domainNotAllowed",
  "auth.noStudentRecord",
  "auth.passwordDisabled",
  "auth.forbidden",
  "auth.sessionExpired",
]);

/** Fictional students who have a record but no portal account yet: used to demonstrate first-time Google linking. */
const DEMO_UNLINKED = [
  { email: "demo-24-0002@students.demo.legaledu.local", name: "Bekzod Aliyev (fictional)" },
  { email: "demo-24-0007@students.demo.legaledu.local", name: "Laziz Murodov (fictional)" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await getSessionUser();
  if (user) redirect(user.role === "student" ? "/my" : "/dashboard");
  const locale = await getLocale();
  const t = makeT(locale);
  const demo = appMode() === "demo";
  const auth = authConfig();
  const sp = await searchParams;
  const initialError = sp.error && LOGIN_ERRORS.has(sp.error) ? sp.error : null;
  return (
    <div className="app-bg flex min-h-screen flex-col lg:flex-row">
      <BrandPanel
        title={t("app.name")}
        tagline={t("auth.brandLine")}
        subjectsLabel={t("auth.panelSubjects")}
        features={[t("auth.feature1"), t("auth.feature2"), t("auth.feature3")]}
        subjects={DEFAULT_SUBJECTS.map((s) => ({ code: s.code, name: locale === "uz" ? s.name_uz : s.name_en, theme: subjectTheme(s) }))}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        {demo && (
          <div className="border-b border-warning/30 bg-warning-soft px-4 py-2 text-center text-xs font-medium text-warning sm:text-sm" role="note">
            {t("app.demoBanner")}
          </div>
        )}
        <div className="flex justify-end p-4">
          <LanguageSwitcher />
        </div>
        <main id="main" className="flex flex-1 items-start justify-center px-4 pb-12 sm:items-center">
          <div className="w-full max-w-md">
            <div className="mb-6 text-center">
              <div className="mb-3 flex items-center justify-center gap-2" aria-hidden="true">
                <span className="h-px w-10 bg-gold/60" />
                <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-gold">
                  <polygon points={starPoints(10, 10, 9)} fill="currentColor" />
                </svg>
                <span className="h-px w-10 bg-gold/60" />
              </div>
              <h1 className="font-serif text-3xl font-bold leading-tight text-foreground">{t("auth.signInTitle")}</h1>
              <p className="mt-1 text-sm text-muted">{t("auth.signInSubtitle")}</p>
            </div>
            <Card className="relative overflow-hidden p-6 pt-7">
              <div className="tile-strip absolute inset-x-0 top-0 h-[6px]" aria-hidden="true" />
              <LoginForm
                initialError={initialError}
                google={auth.google}
                googleSimulated={auth.googleSimulated}
                password={auth.password}
                domains={auth.allowedDomains}
                demoAccounts={demo ? DEMO_ACCOUNTS.map((a) => ({ email: a.email, role: a.role, name: a.full_name })) : []}
                demoUnlinked={demo ? DEMO_UNLINKED : []}
              />
            </Card>
            {demo && auth.password && (
              <p className="mt-4 text-center text-xs text-muted">
                {t("auth.demoAccountsHint")} {t("auth.demoPasswordHint", { password: DEMO_PASSWORD() })}
              </p>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

/** Left panel: a majolica portal with the logo, what the system does and the subject areas it is built for. */
function BrandPanel({
  title,
  tagline,
  subjectsLabel,
  features,
  subjects,
}: {
  title: string;
  tagline: string;
  subjectsLabel: string;
  features: string[];
  subjects: { code: string; name: string; theme: ReturnType<typeof subjectTheme> }[];
}) {
  return (
    <aside className="sidebar relative overflow-hidden px-5 pb-6 pt-5 sm:px-10 sm:pt-7 lg:flex lg:min-h-screen lg:w-[44%] lg:max-w-[640px] lg:flex-col lg:justify-center lg:px-14 lg:py-12">
      <div className="pattern-girih pointer-events-none absolute inset-0 opacity-[0.09]" aria-hidden="true" />
      <svg viewBox="0 0 400 400" className="pointer-events-none absolute -right-28 -top-28 h-[420px] w-[420px] opacity-25 lg:-right-36 lg:-top-24 lg:h-[560px] lg:w-[560px]" aria-hidden="true">
        <g fill="none" stroke="#efc15a" strokeLinejoin="round">
          <polygon points={starPoints(200, 200, 190, 146, 8, 0)} strokeWidth="1.2" />
          <polygon points={starPoints(200, 200, 190, 146, 8, 22.5)} strokeWidth="1.2" />
          <circle cx="200" cy="200" r="112" strokeWidth="1" />
          <polygon points={starPoints(200, 200, 96, 74, 8, 22.5)} strokeWidth="1" />
          <polygon points={starPoints(200, 200, 96, 74, 8, 0)} strokeWidth="1" />
        </g>
      </svg>
      <div className="tile-strip absolute inset-x-0 bottom-0 h-[7px] lg:hidden" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[7px] bg-[linear-gradient(180deg,#e9b949,#2bb3b1_35%,#1f3c96_65%,#e9b949)] lg:block" aria-hidden="true" />
      <Skyline className="pointer-events-none absolute inset-x-0 bottom-0 hidden w-full opacity-[0.16] lg:block" />

      <div className="relative">
        <div className="flex items-center gap-4">
          <BrandMark size={64} className="h-12 w-12 shrink-0 drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)] sm:h-16 sm:w-16 lg:h-20 lg:w-20" />
          <p className="font-serif text-[1.7rem] font-bold leading-none text-foreground sm:text-3xl lg:text-[2.6rem]">{title}</p>
        </div>
        <p className="mt-3 max-w-md font-serif text-base leading-snug text-[#f3e6c4] sm:mt-4 sm:text-lg lg:text-xl">{tagline}</p>
        <ul className="mt-6 hidden space-y-2.5 text-sm text-muted sm:block">
          {features.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#5fd4cb]" aria-hidden="true" />
              {f}
            </li>
          ))}
        </ul>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-[#efc15a] sm:mt-8">{subjectsLabel}</p>
        <ul className="mt-3 grid grid-cols-6 gap-2 lg:grid-cols-3 lg:gap-3">
          {subjects.map((s) => (
            <li key={s.code} className="flex flex-col items-center gap-1.5 rounded-lg text-center sm:bg-white/[0.05] sm:px-1.5 sm:py-2.5 sm:ring-1 sm:ring-white/10" title={s.name}>
              <SubjectEmblem theme={s.theme} size={40} />
              <span className="sr-only text-[11px] leading-tight text-[#e6e9f5] sm:not-sr-only sm:line-clamp-2">{s.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
