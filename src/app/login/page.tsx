import { redirect } from "next/navigation";
import { LanguageSwitcher } from "@/components/app-shell";
import { BrandMark, Wordmark } from "@/components/art/brand";
import { CIPHER_TERMS } from "@/components/art/cipher";
import { CipherField } from "@/components/art/cipher-field";
import { DitherCover } from "@/components/art/dither-cover";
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
  { email: "demo-24-0002@students.demo.codecourt.local", name: "Bekzod Aliyev (fictional)" },
  { email: "demo-24-0007@students.demo.codecourt.local", name: "Laziz Murodov (fictional)" },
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
  const subjects = DEFAULT_SUBJECTS.map((s) => ({ code: s.code, name: locale === "uz" ? s.name_uz : s.name_en, theme: subjectTheme(s) }));
  const features = [t("auth.feature1"), t("auth.feature2"), t("auth.feature3")];
  const terms = CIPHER_TERMS[locale === "en" ? "en" : "uz"];
  return (
    <div className="ink hero relative flex min-h-screen flex-col overflow-hidden">
      <CipherField termsFrom={0} className="cipher-field pointer-events-none absolute inset-0 h-full w-full opacity-80" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_30%_40%,rgba(11,14,19,0.92)_0%,rgba(11,14,19,0.55)_55%,rgba(11,14,19,0.2)_100%)]" aria-hidden="true" />
      {demo && (
        <div className="relative flex border-b border-warning/30 bg-warning-soft text-warning" role="note">
          <span className="hazard w-2.5 shrink-0 opacity-70" aria-hidden="true" />
          <p className="flex-1 px-4 py-2 text-center text-xs font-medium sm:text-sm">{t("app.demoBanner")}</p>
        </div>
      )}
      <div className="relative flex items-center justify-between gap-3 px-4 py-4 sm:px-8 lg:px-14">
        <span className="flex items-center gap-3">
          <BrandMark size={36} />
          <Wordmark name={t("app.name")} className="text-lg text-foreground" />
        </span>
        <LanguageSwitcher />
      </div>

      <div className="relative grid flex-1 items-center gap-10 px-4 pb-10 pt-2 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:gap-16 lg:px-14">
        <section className="order-2 min-w-0 lg:order-1" aria-labelledby="brand-title">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--signal)]">{"// "}{t("app.tagline")}</p>
          <p id="brand-title" className="mt-3 font-display text-[clamp(2.8rem,8vw,6rem)] font-bold leading-[0.92] tracking-[-0.03em] text-foreground">
            <Wordmark name={t("app.name")} />
          </p>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted sm:text-lg">{t("auth.brandLine")}</p>
          <ul className="mt-6 space-y-2 font-mono text-[13px] text-foreground/90">
            {features.map((f, i) => (
              <li key={f} className="flex gap-3">
                <span className="text-[var(--signal)]" aria-hidden="true">
                  [{String(i + 1).padStart(2, "0")}]
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-muted">{t("auth.panelSubjects")}</p>
          <ul className="mt-3 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-3">
            {subjects.map((s) => (
              <li key={s.code} className="chamfer-sm overflow-hidden border border-border bg-[#0b0e13]/70">
                <DitherCover theme={s.theme} seed={s.code} pixel={2} className="h-14 w-full" />
                <p className="truncate px-2.5 py-1.5 text-xs text-foreground/90" title={s.name}>
                  {s.name}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <main id="main" className="order-1 w-full min-w-0 lg:order-2">
          <div className="chamfer island overflow-hidden border border-border bg-[#0e1217]/92 backdrop-blur-md">
            <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 font-mono text-[11px] text-muted" aria-hidden="true">
              <span className="h-2 w-2 bg-[var(--signal)]" />
              <span className="caret truncate">
                <span className="text-[var(--signal)]">codecourt@auth</span>:~$ {t("auth.prompt")}
              </span>
            </div>
            <div className="p-5 sm:p-7">
              <h1 className="font-display text-[1.45rem] font-bold leading-tight text-foreground">{t("auth.signInTitle")}</h1>
              <p className="mt-1.5 text-sm text-muted">{t("auth.signInSubtitle")}</p>
              <div className="mt-6">
                <LoginForm
                  initialError={initialError}
                  google={auth.google}
                  googleSimulated={auth.googleSimulated}
                  password={auth.password}
                  domains={auth.allowedDomains}
                  demoAccounts={demo ? DEMO_ACCOUNTS.map((a) => ({ email: a.email, role: a.role, name: a.full_name })) : []}
                  demoUnlinked={demo ? DEMO_UNLINKED : []}
                />
              </div>
            </div>
          </div>
          {demo && auth.password && (
            <p className="mt-4 text-center text-xs text-muted">
              {t("auth.demoAccountsHint")} {t("auth.demoPasswordHint", { password: DEMO_PASSWORD() })}
            </p>
          )}
        </main>
      </div>

      <div className="ticker relative overflow-hidden border-t border-border bg-[#0b0e13]/80 py-2.5" aria-hidden="true">
        <div className="ticker-track flex w-max gap-8 whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
          {[0, 1].map((k) => (
            <span key={k} className="flex gap-8">
              {terms.map((term) => (
                <span key={term} className="flex items-center gap-8">
                  {term}
                  <span className="text-[var(--signal)]">◆</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
