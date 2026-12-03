import { DEFAULT_SIMILARITY_THRESHOLD, estimateSimilarity } from "@/lib/integrity/similarity";
import type { Assignment, Student, Submission, SubmissionFile } from "@/lib/types";
import { byId, getAuthorizedSubmission, requireStaff, type Ctx } from "./core";

/**
 * Similarity indicators between submissions of the same assignment (current
 * versions only) and byte-identical files across all assignments. These are
 * signals for the lecturer to read both works — never an automatic verdict
 * of plagiarism, and never shown to students.
 */
export interface SimilarityPair {
  assignment: Assignment | null;
  a: { submission: Submission; student: Student | null; file: SubmissionFile };
  b: { submission: Submission; student: Student | null; file: SubmissionFile };
  similarity: number;
  identical: boolean;
}

function clampThreshold(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0.1 && n <= 1 ? n : DEFAULT_SIMILARITY_THRESHOLD;
}

async function load(ctx: Ctx) {
  const [subs, files, students, assignments] = await Promise.all([
    ctx.repo.list("submissions"),
    ctx.repo.list("submission_files"),
    ctx.repo.list("students"),
    ctx.repo.list("assignments"),
  ]);
  const subMap = byId(subs);
  // Current version only: earlier versions of the same work are not compared.
  const current = files.filter((f) => subMap.get(f.submission_id)?.current_version === f.version);
  return { subs, subMap, current, students: byId(students), assignments: byId(assignments) };
}

function comparePairs(
  data: Awaited<ReturnType<typeof load>>,
  files: SubmissionFile[],
  threshold: number,
  includeIdentical: boolean,
): SimilarityPair[] {
  const out: SimilarityPair[] = [];
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const fa = files[i];
      const fb = files[j];
      if (fa.submission_id === fb.submission_id) continue;
      const sa = data.subMap.get(fa.submission_id)!;
      const sb = data.subMap.get(fb.submission_id)!;
      if (sa.student_id === sb.student_id) continue;
      const identical = includeIdentical && fa.sha256 === fb.sha256;
      const similarity = identical ? 1 : sa.assignment_id === sb.assignment_id ? estimateSimilarity(fa.fingerprint, fb.fingerprint) : 0;
      if (!identical && similarity < threshold) continue;
      out.push({
        assignment: data.assignments.get(sa.assignment_id) ?? null,
        a: { submission: sa, student: data.students.get(sa.student_id) ?? null, file: fa },
        b: { submission: sb, student: data.students.get(sb.student_id) ?? null, file: fb },
        similarity: Math.round(similarity * 100) / 100,
        identical,
      });
    }
  }
  // One row per submission pair (the most similar file pair).
  const best = new Map<string, SimilarityPair>();
  for (const p of out) {
    const key = [p.a.submission.id, p.b.submission.id].sort().join(":");
    const prev = best.get(key);
    if (!prev || p.similarity > prev.similarity || (p.identical && !prev.identical)) best.set(key, p);
  }
  return [...best.values()].sort((x, y) => Number(y.identical) - Number(x.identical) || y.similarity - x.similarity);
}

export async function getSimilarityReport(ctx: Ctx, p: { assignment?: string; threshold?: unknown } = {}) {
  requireStaff(ctx);
  const threshold = clampThreshold(p.threshold);
  const data = await load(ctx);
  const files = data.current.filter((f) => !p.assignment || data.subMap.get(f.submission_id)?.assignment_id === p.assignment);
  const pairs = comparePairs(data, files, threshold, true);
  return {
    threshold,
    pairs,
    stats: {
      files: files.length,
      analysed: files.filter((f) => f.fingerprint).length,
      notAnalysable: files.filter((f) => !f.fingerprint).length,
      flagged: pairs.length,
      withPledge: new Set(files.map((f) => f.submission_id).filter((id) => data.subMap.get(id)?.integrity_confirmed_at)).size,
      submissions: new Set(files.map((f) => f.submission_id)).size,
    },
    assignments: [...data.assignments.values()].sort((a, b) => a.code.localeCompare(b.code)),
  };
}

/** Matches for one submission (staff only), for the submission detail page. */
export async function getSubmissionSimilarity(ctx: Ctx, submissionId: string) {
  requireStaff(ctx);
  const sub = await getAuthorizedSubmission(ctx, submissionId);
  const data = await load(ctx);
  const mine = data.current.filter((f) => f.submission_id === sub.id);
  const hashes = new Set(mine.map((f) => f.sha256));
  // Same assignment (text similarity) or byte-identical files anywhere.
  const others = data.current.filter(
    (f) => f.submission_id !== sub.id && (data.subMap.get(f.submission_id)?.assignment_id === sub.assignment_id || hashes.has(f.sha256)),
  );
  const pairs = comparePairs(data, [...mine, ...others], DEFAULT_SIMILARITY_THRESHOLD, true).filter(
    (p) => p.a.submission.id === sub.id || p.b.submission.id === sub.id,
  );
  return {
    pledgeAt: sub.integrity_confirmed_at,
    analysed: mine.some((f) => f.fingerprint),
    matches: pairs.map((p) => (p.a.submission.id === sub.id ? { other: p.b, mine: p.a, similarity: p.similarity, identical: p.identical } : { other: p.a, mine: p.b, similarity: p.similarity, identical: p.identical })),
  };
}
