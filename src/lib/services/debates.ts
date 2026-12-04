import { z } from "zod";
import type { Repo } from "@/lib/db/repo";
import { AppError, invalid, notFound } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import type { Debate, DebateArgument, DebateSide, DebateStatus } from "@/lib/types";
import { audit, byId, isStaff, mustGet, nextCode, requireStaff, requireStudent, studentGroupIds, type Ctx } from "./core";

/** Badge tone for each status. */
export const DEBATE_TONE = { draft: "neutral", open: "success", voting: "warning", closed: "primary" } as const;

/* ---------- input ---------- */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "validation.tooLong")
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

export const debateSchema = z.object({
  motion: z.string().trim().min(3, "validation.required").max(300, "validation.tooLong"),
  description: optionalText(5000),
  subject_id: z
    .union([z.guid(), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
  language: z.enum(["uz", "en"]).default("uz"),
  pro_label: optionalText(60),
  con_label: optionalText(60),
  speaking_seconds: z.coerce.number().int("validation.invalidNumber").min(15, "validation.invalidNumber").max(1800, "validation.invalidNumber").default(120),
  group_ids: z.array(z.guid({ error: "validation.invalidSelection" })).min(1, "debates.groupsRequired").max(50),
});
export type DebateInput = z.input<typeof debateSchema>;

const sideSchema = z.enum(["pro", "con"]);
const argumentSchema = z.object({
  body: z.string().trim().min(3, "debates.argumentTooShort").max(2000, "validation.tooLong"),
  reply_to: z
    .union([z.guid(), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v ? v : null)),
});

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const r = schema.safeParse(input);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const issue of r.error.issues) fields[String(issue.path[0] ?? "form")] ??= issue.message;
    throw invalid(Object.values(fields)[0] ?? "validation.required", fields);
  }
  return r.data;
}

/* ---------- staff ---------- */

async function setGroups(ctx: Ctx, debateId: string, groupIds: string[]) {
  const current = await ctx.repo.list("debate_groups", { eq: { debate_id: debateId } });
  const want = new Set(groupIds);
  for (const g of current) if (!want.has(g.group_id)) await ctx.repo.remove("debate_groups", g.id);
  for (const g of want) if (!current.some((c) => c.group_id === g)) await ctx.repo.insert("debate_groups", { debate_id: debateId, group_id: g });
}

export async function createDebate(ctx: Ctx, input: DebateInput & { open_now?: boolean }): Promise<Debate> {
  requireStaff(ctx);
  const { group_ids, ...data } = parse(debateSchema, input);
  for (const g of group_ids) await mustGet(ctx, "groups", g);
  if (data.subject_id) await mustGet(ctx, "subjects", data.subject_id);
  const now = new Date().toISOString();
  const debate = await ctx.repo.insert("debates", {
    ...data,
    code: await nextCode(ctx, "debates", "DEB-", 4),
    status: input.open_now ? "open" : "draft",
    opened_at: input.open_now ? now : null,
    closed_at: null,
    created_by: ctx.user.id,
  });
  await setGroups(ctx, debate.id, group_ids);
  await audit(ctx, "debate.create", "debates", debate.id, { code: debate.code, open: Boolean(input.open_now) });
  return debate;
}

export async function updateDebate(ctx: Ctx, id: string, input: DebateInput): Promise<Debate> {
  requireStaff(ctx);
  await mustGet(ctx, "debates", id);
  const { group_ids, ...data } = parse(debateSchema, input);
  for (const g of group_ids) await mustGet(ctx, "groups", g);
  if (data.subject_id) await mustGet(ctx, "subjects", data.subject_id);
  const debate = await ctx.repo.update("debates", id, data);
  await setGroups(ctx, id, group_ids);
  await audit(ctx, "debate.update", "debates", id, null);
  return debate;
}

/** Allowed status changes: draft → open → voting → closed, with a way back while class is still running. */
export const DEBATE_TRANSITIONS: Record<DebateStatus, DebateStatus[]> = {
  draft: ["open"],
  open: ["voting", "closed", "draft"],
  voting: ["closed", "open"],
  closed: ["open", "voting"],
};

export async function setDebateStatus(ctx: Ctx, id: string, status: DebateStatus): Promise<Debate> {
  requireStaff(ctx);
  const next = parse(z.enum(["draft", "open", "voting", "closed"]), status);
  const d = await mustGet(ctx, "debates", id);
  if (!DEBATE_TRANSITIONS[d.status].includes(next)) throw invalid("debates.badTransition");
  if (next !== "draft" && (await ctx.repo.list("debate_groups", { eq: { debate_id: id } })).length === 0) throw invalid("debates.groupsRequired");
  const now = new Date().toISOString();
  const updated = await ctx.repo.update("debates", id, {
    status: next,
    opened_at: next === "open" ? (d.opened_at ?? now) : d.opened_at,
    closed_at: next === "closed" ? now : null,
  });
  await audit(ctx, "debate.status", "debates", id, { from: d.status, to: next });
  return updated;
}

export async function deleteDebate(ctx: Ctx, id: string) {
  requireStaff(ctx);
  const d = await mustGet(ctx, "debates", id);
  await ctx.repo.remove("debates", id);
  await audit(ctx, "debate.delete", "debates", id, { code: d.code });
}

/** Students of the debate's groups (active enrolment only). */
async function eligibleStudents(repo: Repo, debateId: string) {
  const groups = (await repo.list("debate_groups", { eq: { debate_id: debateId } })).map((g) => g.group_id);
  if (groups.length === 0) return [];
  const memberships = await repo.list("group_memberships", { in: { column: "group_id", values: groups } });
  const ids = [...new Set(memberships.map((m) => m.student_id))];
  if (ids.length === 0) return [];
  return (await repo.list("students", { in: { column: "id", values: ids } })).filter((s) => s.enrollment_status === "active");
}

/**
 * Splits students into the two sides at random, keeping them balanced.
 * "fill" only places students who have not chosen yet; "all" redraws everyone.
 */
export async function assignSides(ctx: Ctx, id: string, mode: "fill" | "all", random: () => number = Math.random) {
  requireStaff(ctx);
  const d = await mustGet(ctx, "debates", id);
  if (d.status === "closed") throw invalid("debates.closedNoChanges");
  const students = await eligibleStudents(ctx.repo, id);
  const existing = await ctx.repo.list("debate_participants", { eq: { debate_id: id } });
  const keep = mode === "fill" ? existing.filter((p) => students.some((s) => s.id === p.student_id)) : [];
  const counts = { pro: keep.filter((p) => p.side === "pro").length, con: keep.filter((p) => p.side === "con").length };
  const todo = students.filter((s) => !keep.some((p) => p.student_id === s.id));
  // Fisher–Yates shuffle, then deal to the smaller side (ties: alternate from a random first side).
  for (let i = todo.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [todo[i], todo[j]] = [todo[j], todo[i]];
  }
  let toggle: DebateSide = random() < 0.5 ? "pro" : "con";
  for (const s of todo) {
    const side: DebateSide = counts.pro < counts.con ? "pro" : counts.con < counts.pro ? "con" : toggle;
    if (counts.pro === counts.con) toggle = toggle === "pro" ? "con" : "pro";
    counts[side] += 1;
    const row = existing.find((p) => p.student_id === s.id);
    if (row) await ctx.repo.update("debate_participants", row.id, { side, assigned_by_lecturer: true });
    else await ctx.repo.insert("debate_participants", { debate_id: id, student_id: s.id, side, assigned_by_lecturer: true });
  }
  await audit(ctx, "debate.assign_sides", "debates", id, { mode, placed: todo.length });
  return { placed: todo.length, pro: counts.pro, con: counts.con };
}

export async function moderateArgument(ctx: Ctx, argumentId: string, patch: { highlighted?: boolean; hidden?: boolean }) {
  requireStaff(ctx);
  const a = await mustGet(ctx, "debate_arguments", argumentId);
  const next: Partial<DebateArgument> = {};
  if (typeof patch.highlighted === "boolean") next.highlighted = patch.highlighted;
  if (typeof patch.hidden === "boolean") next.hidden = patch.hidden;
  await ctx.repo.update("debate_arguments", a.id, next);
  await audit(ctx, "debate.moderate", "debate_arguments", a.id, next as Record<string, unknown>);
}

export async function listDebates(ctx: Ctx) {
  requireStaff(ctx);
  const [debates, links, groups, participants, args, votes] = await Promise.all([
    ctx.repo.list("debates", { order: { column: "created_at", ascending: false } }),
    ctx.repo.list("debate_groups"),
    ctx.repo.list("groups"),
    ctx.repo.list("debate_participants"),
    ctx.repo.list("debate_arguments"),
    ctx.repo.list("debate_votes"),
  ]);
  const gMap = byId(groups);
  return debates.map((d) => ({
    debate: d,
    groups: links.filter((l) => l.debate_id === d.id).map((l) => gMap.get(l.group_id)?.name ?? "—"),
    participants: participants.filter((p) => p.debate_id === d.id).length,
    arguments: args.filter((a) => a.debate_id === d.id).length,
    votes: votes.filter((v) => v.debate_id === d.id).length,
  }));
}

/* ---------- students ---------- */

/** A student sees a debate once it leaves draft, and only when it targets one of their groups. */
async function studentDebate(ctx: Ctx, id: string): Promise<{ debate: Debate; studentId: string }> {
  const studentId = requireStudent(ctx);
  const debate = await ctx.repo.get("debates", id);
  if (!debate || debate.status === "draft") throw notFound();
  const [mine, targets] = await Promise.all([studentGroupIds(ctx, studentId), ctx.repo.list("debate_groups", { eq: { debate_id: id } })]);
  if (!targets.some((t) => mine.includes(t.group_id))) throw notFound();
  return { debate, studentId };
}

export async function listDebatesForStudent(ctx: Ctx) {
  const studentId = requireStudent(ctx);
  const mine = await studentGroupIds(ctx, studentId);
  if (mine.length === 0) return [];
  const targets = await ctx.repo.list("debate_groups", { in: { column: "group_id", values: mine } });
  const ids = [...new Set(targets.map((t) => t.debate_id))];
  if (ids.length === 0) return [];
  const [debates, sides] = await Promise.all([
    ctx.repo.list("debates", { in: { column: "id", values: ids }, order: { column: "created_at", ascending: false } }),
    ctx.repo.list("debate_participants", { eq: { student_id: studentId } }),
  ]);
  return debates.filter((d) => d.status !== "draft").map((d) => ({ debate: d, side: sides.find((s) => s.debate_id === d.id)?.side ?? null }));
}

export async function joinDebate(ctx: Ctx, id: string, side: DebateSide) {
  const s = parse(sideSchema, side);
  const { debate, studentId } = await studentDebate(ctx, id);
  if (debate.status !== "open") throw invalid("debates.notOpen");
  const existing = (await ctx.repo.list("debate_participants", { eq: { debate_id: id, student_id: studentId } }))[0];
  if (existing) {
    if (existing.side === s) return existing;
    if (existing.assigned_by_lecturer) throw invalid("debates.sideAssigned");
    const posted = await ctx.repo.list("debate_arguments", { eq: { debate_id: id, student_id: studentId }, limit: 1 });
    if (posted.length) throw invalid("debates.sideLocked");
    return ctx.repo.update("debate_participants", existing.id, { side: s });
  }
  return ctx.repo.insert("debate_participants", { debate_id: id, student_id: studentId, side: s, assigned_by_lecturer: false });
}

export async function postArgument(ctx: Ctx, id: string, input: { body: string; reply_to?: string | null }): Promise<DebateArgument> {
  const data = parse(argumentSchema, input);
  const { debate, studentId } = await studentDebate(ctx, id);
  if (debate.status !== "open") throw invalid("debates.notOpen");
  const me = (await ctx.repo.list("debate_participants", { eq: { debate_id: id, student_id: studentId } }))[0];
  if (!me) throw invalid("debates.chooseSideFirst");
  if (!rateLimit(`debate:${ctx.user.id}`, 6, 60_000).ok) throw new AppError("rate_limited", "errors.rateLimited");
  if (data.reply_to) {
    const target = await ctx.repo.get("debate_arguments", data.reply_to);
    if (!target || target.debate_id !== id || target.hidden) throw notFound();
    if (target.side === me.side) throw invalid("debates.rebutOtherSide");
  }
  const arg = await ctx.repo.insert("debate_arguments", {
    debate_id: id,
    student_id: studentId,
    side: me.side,
    kind: data.reply_to ? "rebuttal" : "argument",
    reply_to: data.reply_to,
    body: data.body,
    highlighted: false,
    hidden: false,
  });
  return arg;
}

export async function castVote(ctx: Ctx, id: string, side: DebateSide) {
  const s = parse(sideSchema, side);
  const { debate, studentId } = await studentDebate(ctx, id);
  if (debate.status !== "voting") throw invalid("debates.votingClosed");
  const existing = (await ctx.repo.list("debate_votes", { eq: { debate_id: id, student_id: studentId } }))[0];
  if (existing) return existing.side === s ? existing : ctx.repo.update("debate_votes", existing.id, { side: s });
  return ctx.repo.insert("debate_votes", { debate_id: id, student_id: studentId, side: s });
}

/* ---------- the board (both roles) ---------- */

/** "Aziza Tursunova" → "Aziza T." (classmates see a short name, never the full record). */
export function shortName(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[1][0]}.`;
}

export interface BoardArgument extends DebateArgument {
  author: string;
  mine: boolean;
}

/**
 * Everything a debate page needs. Staff read with their own access. For a
 * student the debate is authorized first; names of classmates (short form)
 * and totals then come from `sys`, the privileged reader the mini-test engine
 * also uses, because students cannot read other students' records directly.
 * Vote totals are shown to students only after the debate is closed.
 */
export async function getDebateBoard(ctx: Ctx, id: string, sys: Repo | null) {
  const staff = isStaff(ctx.user);
  let debate: Debate;
  let studentId: string | null = null;
  if (staff) debate = await mustGet(ctx, "debates", id);
  else ({ debate, studentId } = await studentDebate(ctx, id));
  const reader: Repo | null = staff ? ctx.repo : sys;

  const [targets, subject] = await Promise.all([ctx.repo.list("debate_groups", { eq: { debate_id: id } }), debate.subject_id ? ctx.repo.get("subjects", debate.subject_id) : null]);
  const groups = staff && targets.length ? await ctx.repo.list("groups", { in: { column: "id", values: targets.map((t) => t.group_id) } }) : [];

  const argsAll = await (reader ?? ctx.repo).list("debate_arguments", { eq: { debate_id: id }, order: { column: "created_at" } });
  const visible = staff ? argsAll : argsAll.filter((a) => !a.hidden || a.student_id === studentId);
  const participants = reader ? await reader.list("debate_participants", { eq: { debate_id: id } }) : [];
  const votes = reader ? await reader.list("debate_votes", { eq: { debate_id: id } }) : [];
  const authorIds = [...new Set([...visible.map((a) => a.student_id), ...participants.map((p) => p.student_id)].filter((x): x is string => Boolean(x)))];
  const students = reader && authorIds.length ? await reader.list("students", { in: { column: "id", values: authorIds } }) : [];
  const sMap = byId(students);

  const args: BoardArgument[] = visible.map((a) => ({
    ...a,
    author: staff ? (sMap.get(a.student_id ?? "")?.full_name ?? "—") : a.student_id === studentId ? "" : reader ? shortName(sMap.get(a.student_id ?? "")?.full_name) : "—",
    mine: a.student_id !== null && a.student_id === studentId,
  }));

  const me = studentId ? ((reader ? participants : await ctx.repo.list("debate_participants", { eq: { debate_id: id, student_id: studentId } })).find((p) => p.student_id === studentId) ?? null) : null;
  const myVote = studentId ? ((await ctx.repo.list("debate_votes", { eq: { debate_id: id, student_id: studentId } }))[0]?.side ?? null) : null;
  const showTotals = staff || debate.status === "closed";
  const count = (rows: { side: DebateSide }[], side: DebateSide) => rows.filter((r) => r.side === side).length;
  return {
    debate,
    subject,
    groups: groups.map((g) => g.name),
    arguments: args,
    sides: reader ? { pro: count(participants, "pro"), con: count(participants, "con") } : null,
    roster: staff
      ? participants
          .map((p) => ({ id: p.id, student_id: p.student_id, side: p.side, assigned: p.assigned_by_lecturer, name: sMap.get(p.student_id)?.full_name ?? "—", code: sMap.get(p.student_id)?.student_code ?? "" }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : [],
    votes: reader ? { cast: votes.length, pro: showTotals ? count(votes, "pro") : null, con: showTotals ? count(votes, "con") : null } : null,
    mySide: me?.side ?? null,
    myAssigned: me?.assigned_by_lecturer ?? false,
    myVote,
    canSwitch: Boolean(me && !me.assigned_by_lecturer && !args.some((a) => a.mine)),
    /** False in Supabase mode without the service-role key: names and totals are then not available to students. */
    full: Boolean(reader),
  };
}
export type DebateBoard = Awaited<ReturnType<typeof getDebateBoard>>;
