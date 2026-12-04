"use client";

import { AlertTriangle, CheckCircle2, CircleDashed, Server, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { runBackendCheckAction } from "@/app/actions/backend";
import { useI18n } from "@/components/i18n-provider";
import { Alert, Button } from "@/components/ui";
import type { CheckResult } from "@/lib/backend-check";

const ICON = {
  ok: <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" />,
  warn: <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />,
  fail: <XCircle className="h-4 w-4 text-danger" aria-hidden="true" />,
  skip: <CircleDashed className="h-4 w-4 text-muted" aria-hidden="true" />,
};

export function BackendCheck() {
  const { t, tm } = useI18n();
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ demo: boolean; results: CheckResult[] } | null>(null);
  const run = () =>
    start(async () => {
      const res = await runBackendCheckAction();
      if (res.ok) setState(res.data);
      else toast.error(tm(res.error));
    });
  const failed = state?.results.some((r) => r.status === "fail");
  const warned = state?.results.some((r) => r.status === "warn");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t("backendCheck.description")}</p>
      <Button onClick={run} disabled={pending} variant="outline">
        <Server className="h-4 w-4" aria-hidden="true" />
        {pending ? t("backendCheck.running") : t("backendCheck.run")}
      </Button>
      {state?.demo && <Alert tone="warning">{t("backendCheck.demo")}</Alert>}
      {state && !state.demo && (
        <>
          <Alert tone={failed ? "danger" : warned ? "warning" : "success"}>{failed ? t("backendCheck.someFailed") : warned ? t("backendCheck.warnings") : t("backendCheck.allOk")}</Alert>
          <ol className="divide-y divide-border rounded-md border border-border" aria-label={t("backendCheck.title")}>
            {state.results.map((r) => (
              <li key={r.id} className="flex gap-3 px-3 py-2.5 text-sm">
                <span className="mt-0.5">{ICON[r.status]}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-medium text-foreground">{t(`backendCheck.checks.${r.id}.label`)}</span>
                    <span className="text-xs text-muted">
                      {t(`backendCheck.status.${r.status}`)}
                      {r.detail ? ` · ${r.detail}` : ""}
                    </span>
                  </p>
                  {(r.status === "fail" || r.status === "warn") && <p className="mt-1 break-words text-xs text-muted">{t(`backendCheck.checks.${r.id}.fix`)}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
