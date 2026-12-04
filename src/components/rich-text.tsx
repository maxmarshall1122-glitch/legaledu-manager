import { Fragment, type ReactNode } from "react";

/** **bold** inside a line, rendered as React nodes (never as HTML). */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBER = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^#{1,4}\s+(.*)$/;

/**
 * A small, safe renderer for the plain formatting the AI assistant is asked to
 * use: paragraphs, "-" and "1." lists, "#" headings and **bold**. Everything
 * else is shown as text; nothing is ever inserted as HTML.
 */
export function RichText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flushPara = () => {
    if (para.length === 0) return;
    const lines = para;
    out.push(
      <p key={out.length} className="my-2 first:mt-0 last:mb-0">
        {lines.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {inline(l)}
          </Fragment>
        ))}
      </p>,
    );
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const { ordered, items } = list;
    const List = ordered ? "ol" : "ul";
    out.push(
      <List key={out.length} className={`my-2 space-y-1 pl-5 first:mt-0 last:mb-0 ${ordered ? "list-decimal" : "list-disc"}`}>
        {items.map((it, i) => (
          <li key={i}>{inline(it)}</li>
        ))}
      </List>,
    );
    list = null;
  };

  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    if (line.trim() === "") {
      flushPara();
      flushList();
      continue;
    }
    const b = BULLET.exec(line);
    const n = b ? null : NUMBER.exec(line);
    if (b || n) {
      flushPara();
      const ordered = Boolean(n);
      if (list && list.ordered !== ordered) flushList();
      list ??= { ordered, items: [] };
      list.items.push((b ?? n)![1]);
      continue;
    }
    flushList();
    const h = HEADING.exec(line);
    if (h) {
      flushPara();
      out.push(
        <p key={out.length} className="mt-3 font-semibold first:mt-0">
          {inline(h[1])}
        </p>,
      );
      continue;
    }
    para.push(line);
  }
  flushPara();
  flushList();
  return <>{out}</>;
}
