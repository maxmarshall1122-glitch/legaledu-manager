import { describe, expect, it } from "vitest";
import { emailDomainAllowed, parseDomainList } from "@/lib/auth/domains";
import { AppError } from "@/lib/errors";
import { computeFingerprint, estimateSimilarity } from "@/lib/integrity/similarity";
import { getSimilarityReport, getSubmissionSimilarity } from "@/lib/services/integrity";
import { uploadSubmission } from "@/lib/services/submissions";
import { LIMITS, txtFile, world } from "./helpers";

const words = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${(i * 7919) % 1009}`).join(" ");
const sim = (a: string, b: string) => estimateSimilarity(computeFingerprint(a)?.signature, computeFingerprint(b)?.signature);
const key = (e: unknown) => (e as AppError).messageKey;
const code = (e: unknown) => (e as AppError).code;

describe("similarity fingerprints (indicator only)", () => {
  it("scores identical, near-identical and unrelated texts sensibly", () => {
    const base = words("w", 200);
    const edited = base.split(" ").map((w, i) => (i % 40 === 0 ? `changed${i}` : w)).join(" ");
    expect(sim(base, base)).toBe(1);
    expect(sim(base, edited)).toBeGreaterThan(0.6);
    expect(sim(base, words("z", 200))).toBeLessThan(0.2);
  });

  it("ignores case, punctuation and the different Uzbek apostrophes", () => {
    const a = "Oʻzbekiston Respublikasi qonunchiligiga koʻra maʼlumotlar himoya qilinadi va saqlanadi.";
    const b = "o'zbekiston respublikasi QONUNCHILIGIGA ko‘ra ma’lumotlar, himoya qilinadi va saqlanadi";
    expect(sim(a, b)).toBe(1);
  });

  it("does not fingerprint texts that are too short to compare", () => {
    expect(computeFingerprint("bir ikki uch")).toBeNull();
    expect(estimateSimilarity(null, computeFingerprint(words("w", 50))?.signature)).toBe(0);
  });
});

describe("integrity pledge on student uploads", () => {
  it("requires the pledge from students and records when it was given", async () => {
    const w = await world();
    const a2 = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Legal terminology"))!;
    await expect(uploadSubmission(w.student1, { assignment_id: a2.id, files: [txtFile("work.txt")] }, LIMITS)).rejects.toSatisfy(
      (e: unknown) => key(e) === "submissions.pledgeRequired",
    );
    const s = await uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [txtFile("work.txt")] }, LIMITS);
    expect(s.integrity_confirmed_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("checks access before the pledge, and staff uploads carry no pledge", async () => {
    const w = await world();
    const crim = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Ehtiyotsizlik"))!;
    await expect(uploadSubmission(w.student1, { assignment_id: crim.id, files: [txtFile("x.txt")] }, LIMITS)).rejects.toSatisfy((e: unknown) => code(e) === "not_found");
    const a2 = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Legal terminology"))!;
    const s = await uploadSubmission(w.lecturer, { assignment_id: a2.id, student_id: w.byCode("DEMO-24-0003").id, files: [txtFile("paper.txt")] }, LIMITS);
    expect(s.integrity_confirmed_at).toBeNull();
  });
});

describe("similarity report", () => {
  it("flags the near-identical seeded essays for staff, never as a verdict", async () => {
    const w = await world();
    const r = await getSimilarityReport(w.lecturer);
    expect(r.threshold).toBe(0.5);
    const pair = r.pairs.find((p) => [p.a.student?.student_code, p.b.student?.student_code].sort().join() === "DEMO-24-0001,DEMO-24-0003");
    expect(pair).toBeDefined();
    expect(pair!.identical).toBe(false);
    expect(pair!.similarity).toBeGreaterThanOrEqual(0.5);
    expect(r.stats.withPledge).toBeLessThanOrEqual(r.stats.submissions);
    // invalid thresholds fall back to the default; a high threshold hides the pair
    expect((await getSimilarityReport(w.lecturer, { threshold: "5" })).threshold).toBe(0.5);
    expect((await getSimilarityReport(w.lecturer, { threshold: "0.95" })).pairs.some((p) => p === pair)).toBe(false);
  });

  it("finds byte-identical files across different assignments", async () => {
    const w = await world();
    const dilshod = (await w.repo.list("submissions")).find((s) => s.student_id === w.byCode("DEMO-24-0003").id)!;
    const file = (await w.repo.list("submission_files", { eq: { submission_id: dilshod.id } }))[0];
    const bytes = w.storage.files.get(file.storage_key)!;
    const a2 = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Legal terminology"))!;
    const copy = await uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [{ name: "copy.txt", type: "text/plain", bytes }] }, LIMITS);
    const mine = await getSubmissionSimilarity(w.lecturer, copy.id);
    expect(mine.pledgeAt).not.toBeNull();
    expect(mine.matches.some((m) => m.identical && m.other.submission.id === dilshod.id)).toBe(true);
  });

  it("is staff-only", async () => {
    const w = await world();
    const own = (await w.repo.list("submissions")).find((s) => s.student_id === w.student1.user.student_id)!;
    await expect(getSimilarityReport(w.student1)).rejects.toSatisfy((e: unknown) => code(e) === "forbidden");
    await expect(getSubmissionSimilarity(w.student1, own.id)).rejects.toSatisfy((e: unknown) => code(e) === "forbidden");
  });
});

describe("Google sign-in email-domain allow-list", () => {
  it("parses and normalises the configured list", () => {
    expect(parseDomainList(" Uni.UZ, @students.uni.uz ;; bad_domain, x  uni.uz")).toEqual(["uni.uz", "students.uni.uz"]);
    expect(parseDomainList(undefined)).toEqual([]);
  });

  it("accepts the domain and its subdomains only", () => {
    const allowed = ["uni.uz"];
    expect(emailDomainAllowed("Ali@Uni.uz", allowed)).toBe(true);
    expect(emailDomainAllowed("ali@students.uni.uz", allowed)).toBe(true);
    expect(emailDomainAllowed("ali@evil-uni.uz", allowed)).toBe(false);
    expect(emailDomainAllowed("ali@uni.uz.evil.com", allowed)).toBe(false);
    expect(emailDomainAllowed("ali@", allowed)).toBe(false);
    expect(emailDomainAllowed(null, allowed)).toBe(false);
    expect(emailDomainAllowed("anyone@gmail.com", [])).toBe(true);
  });
});
