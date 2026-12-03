"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import { demoGoogleSignInAction, googleSignInAction, signInAction } from "@/app/actions/session";
import { Modal } from "@/components/client-ui";
import { useI18n } from "@/components/i18n-provider";
import { Alert, Badge, Button, Field, Input } from "@/components/ui";

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

function DemoGoogleDialog({
  open,
  onOpenChange,
  accounts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  accounts: { email: string; name: string; note: string }[];
}) {
  const { t, tm } = useI18n();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [other, setOther] = useState("");
  const choose = (email: string) =>
    start(async () => {
      setError(null);
      const res = await demoGoogleSignInAction(email);
      if (res?.error) setError(tm(res.error));
    });
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("auth.googleDemoTitle")} description={t("auth.googleDemoBody")}>
      <div className="space-y-3">
        <Badge tone="warning">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          {t("auth.googleDemoBadge")}
        </Badge>
        {error && <Alert tone="danger">{error}</Alert>}
        <ul className="divide-y divide-border rounded-md border border-border">
          {accounts.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                disabled={pending}
                onClick={() => choose(a.email)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-muted disabled:opacity-60"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary" aria-hidden="true">
                  {a.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{a.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {a.email} · {a.note}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (other.trim()) choose(other);
          }}
        >
          <label htmlFor="demo-google-other" className="sr-only">
            {t("auth.googleOtherAccount")}
          </label>
          <Input id="demo-google-other" type="email" value={other} onChange={(e) => setOther(e.target.value)} placeholder={t("auth.googleOtherAccount")} maxLength={254} />
          <Button type="submit" variant="outline" disabled={pending || !other.trim()}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t("auth.continue")}
          </Button>
        </form>
      </div>
    </Modal>
  );
}

export function LoginForm({
  initialError,
  google,
  googleSimulated,
  password,
  domains,
  demoAccounts,
  demoUnlinked,
}: {
  initialError: string | null;
  google: boolean;
  googleSimulated: boolean;
  password: boolean;
  domains: string[];
  demoAccounts: { email: string; role: string; name: string }[];
  demoUnlinked: { email: string; name: string }[];
}) {
  const { t, tm } = useI18n();
  const [state, formAction, pending] = useActionState(signInAction, {});
  const [gState, googleAction, gPending] = useActionState(googleSignInAction, {});
  const [demoOpen, setDemoOpen] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const error = state?.error ?? gState?.error ?? initialError;
  return (
    <div className="space-y-5">
      {error && <Alert tone="danger">{tm(error)}</Alert>}
      {google && (
        <div className="space-y-2">
          {googleSimulated ? (
            <Button variant="outline" className="w-full justify-center" onClick={() => setDemoOpen(true)}>
              <GoogleMark />
              {t("auth.continueWithGoogle")}
            </Button>
          ) : (
            <form action={googleAction}>
              <Button type="submit" variant="outline" className="w-full justify-center" disabled={gPending}>
                {gPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <GoogleMark />}
                {t("auth.continueWithGoogle")}
              </Button>
            </form>
          )}
          <p className="text-center text-xs text-muted">
            {domains.length ? t("auth.googleDomainsHint", { domains: domains.map((d) => `@${d}`).join(", ") }) : t("auth.googleHint")}
          </p>
          {googleSimulated && (
            <DemoGoogleDialog
              open={demoOpen}
              onOpenChange={setDemoOpen}
              accounts={[
                ...demoAccounts.map((a) => ({ email: a.email, name: a.name, note: t(`roles.${a.role as "admin"}`) })),
                ...demoUnlinked.map((a) => ({ email: a.email, name: a.name, note: t("auth.googleDemoFirstLink") })),
              ]}
            />
          )}
        </div>
      )}
      {google && password && (
        <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted" aria-hidden="true">
          <span className="h-px flex-1 bg-border" />
          {t("auth.or")}
          <span className="h-px flex-1 bg-border" />
        </div>
      )}
      {password && (
        <form action={formAction} className="space-y-4" noValidate>
          <Field label={t("auth.email")} htmlFor="email" required>
            <Input ref={emailRef} id="email" name="email" type="email" autoComplete="username" required maxLength={254} />
          </Field>
          <Field label={t("auth.password")} htmlFor="password" required>
            <Input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
          </Field>
          <Button type="submit" className="w-full justify-center" disabled={pending}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {pending ? t("auth.signingIn") : t("auth.signIn")}
          </Button>
        </form>
      )}
      {password && demoAccounts.length > 0 && (
        <div className="border-t border-border pt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("auth.demoAccountsTitle")}</p>
          <ul className="space-y-1.5">
            {demoAccounts.map((a) => (
              <li key={a.email} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-foreground">{a.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {t(`roles.${a.role as "admin"}`)} · {a.email}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (emailRef.current) emailRef.current.value = a.email;
                    document.getElementById("password")?.focus();
                  }}
                >
                  {t("auth.useAccount")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
