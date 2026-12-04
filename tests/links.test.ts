import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { checkLink, checkLinks, detectProvider, MAX_LINKS } from "@/lib/links";
import { getSubmissionDetail, uploadSubmission } from "@/lib/services/submissions";
import { LIMITS, txtFile, world } from "./helpers";

describe("submission links: validation", () => {
  it("accepts https links to presentation services and recognises the provider", () => {
    const cases: [string, string][] = [
      ["https://www.canva.com/design/DAF1234abcd/view", "canva"],
      ["https://canva.link/abc123", "canva"],
      ["https://docs.google.com/presentation/d/1AbC/edit?usp=sharing", "google_slides"],
      ["https://docs.google.com/document/d/1AbC/edit", "google_docs"],
      ["https://drive.google.com/file/d/1AbC/view", "google_drive"],
      ["https://prezi.com/p/abcd/my-talk/", "prezi"],
      ["https://gamma.app/docs/xyz", "gamma"],
      ["https://www.figma.com/file/abc", "figma"],
      ["https://miro.com/app/board/abc=/", "miro"],
      ["https://1drv.ms/p/s!abc", "onedrive"],
      ["https://contoso.sharepoint.com/:p:/g/abc", "onedrive"],
      ["https://www.dropbox.com/s/abc/talk.pptx?dl=0", "dropbox"],
      ["https://youtu.be/dQw4w9WgXcQ", "youtube"],
      ["https://github.com/someone/repo", "github"],
      ["https://example.org/talk", "other"],
    ];
    for (const [url, provider] of cases) {
      const r = checkLink(url);
      expect(r.ok, url).toBe(true);
      if (r.ok) expect(r.provider, url).toBe(provider);
    }
  });

  it("does not trust look-alike domains", () => {
    expect(detectProvider(new URL("https://canva.com.evil.example/design"))).toBe("other");
    expect(detectProvider(new URL("https://notcanva.com/design"))).toBe("other");
    expect(detectProvider(new URL("https://docs.google.com.evil.example/presentation"))).toBe("other");
  });

  it("rejects scripts, plain http, credentials and local or internal addresses", () => {
    const bad: [string, string][] = [
      ["javascript:alert(1)", "validation.linkHttps"],
      ["data:text/html,<script>alert(1)</script>", "validation.linkHttps"],
      ["http://www.canva.com/design/x", "validation.linkHttps"],
      ["ftp://example.org/file", "validation.linkHttps"],
      ["https://user:pass@example.org/", "validation.linkInvalid"],
      ["https://localhost/x", "validation.linkHost"],
      ["https://127.0.0.1/x", "validation.linkHost"],
      ["https://2130706433/x", "validation.linkHost"], // 127.0.0.1 in decimal
      ["https://[::1]/x", "validation.linkHost"],
      ["https://169.254.169.254/latest/meta-data", "validation.linkHost"],
      ["https://intranet/x", "validation.linkHost"],
      ["https://printer.local/x", "validation.linkHost"],
      ["https://example.org:8443/x", "validation.linkHost"],
      ["https://exa mple.org/", "validation.linkInvalid"],
      ["not a url", "validation.linkInvalid"],
      [`https://example.org/${"a".repeat(2100)}`, "validation.linkTooLong"],
    ];
    for (const [url, key] of bad) {
      const r = checkLink(url);
      expect(r.ok, url).toBe(false);
      if (!r.ok) expect(r.error.split("|")[0], url).toBe(key);
    }
  });

  it("normalises the URL, trims and caps the title, and drops duplicates", () => {
    const r = checkLink("  https://WWW.Canva.com/design/abc  ", `  My\u0000 talk ${"x".repeat(200)}`);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.url).toBe("https://www.canva.com/design/abc");
      expect(r.title!.startsWith("My talk")).toBe(true);
      expect(r.title!.length).toBeLessThanOrEqual(120);
    }
    const list = checkLinks([{ url: "https://prezi.com/p/a" }, { url: "https://prezi.com/p/a" }, { url: "" }]);
    expect(list.ok && list.links.length).toBe(1);
    const tooMany = checkLinks(Array.from({ length: MAX_LINKS + 1 }, (_, i) => ({ url: `https://example.org/${i}` })));
    expect(tooMany.ok).toBe(false);
  });
});

describe("submission links: upload", () => {
  it("a student can hand in a presentation as a Canva link only, and it is kept per version", async () => {
    const w = await world();
    const a2 = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Legal terminology"))!;
    const s = await uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [], links: [{ url: "https://www.canva.com/design/DAFdemo/view", title: "Taqdimot" }] }, LIMITS);
    expect(s.current_version).toBe(1);
    const s2 = await uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [txtFile("notes.txt")], links: [{ url: "https://docs.google.com/presentation/d/1demo/edit" }] }, LIMITS);
    expect(s2.current_version).toBe(2);
    const d = await getSubmissionDetail(w.lecturer, s.id);
    expect(d.filesByVersion.map((v) => [v.version, v.files.length, v.links.map((l) => l.provider)])).toEqual([
      [2, 1, ["google_slides"]],
      [1, 0, ["canva"]],
    ]);
    const link = d.filesByVersion[1].links[0];
    expect(link).toMatchObject({ title: "Taqdimot", added_by: w.student1.user.id, url: "https://www.canva.com/design/DAFdemo/view" });
  });

  it("requires a file or a link, rejects unsafe links, and never shows one student's links to another", async () => {
    const w = await world();
    const a2 = (await w.repo.list("assignments")).find((a) => a.title.startsWith("Legal terminology"))!;
    const before = (await w.repo.list("submission_links")).length; // the demo seed has one fictional Canva link
    await expect(uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [], links: [] }, LIMITS)).rejects.toSatisfy(
      (e: unknown) => (e as AppError).messageKey === "validation.fileOrLinkRequired",
    );
    await expect(uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [], links: [{ url: "javascript:alert(document.cookie)" }] }, LIMITS)).rejects.toSatisfy(
      (e: unknown) => (e as AppError).messageKey.startsWith("validation.linkHttps"),
    );
    // nothing was stored by the rejected attempts
    expect(await w.repo.list("submission_links")).toHaveLength(before);
    const s = await uploadSubmission(w.student1, { integrity_confirmed: true, assignment_id: a2.id, files: [], links: [{ url: "https://prezi.com/p/mine" }] }, LIMITS);
    await expect(getSubmissionDetail(w.student2, s.id)).rejects.toBeInstanceOf(AppError);
  });
});
