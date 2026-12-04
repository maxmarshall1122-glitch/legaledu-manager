import { describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import {
  assignSides,
  castVote,
  createDebate,
  getDebateBoard,
  joinDebate,
  listDebates,
  listDebatesForStudent,
  moderateArgument,
  postArgument,
  setDebateStatus,
  shortName,
} from "@/lib/services/debates";
import { world } from "./helpers";

const key = (e: unknown) => (e as AppError).messageKey;

async function setup() {
  const w = await world();
  const groups = await w.repo.list("groups");
  const g = (name: string) => groups.find((x) => x.name === name)!.id;
  const debate = await createDebate(w.lecturer, { motion: "Test motion: encryption backdoors should be mandatory", group_ids: [g("LAW-101")], speaking_seconds: 60 });
  // a classmate of student1 (LAW-101) with a portal account, for multi-student checks
  const classmate = w.byCode("DEMO-24-0002");
  const peer = w.ctx({ id: "00000000-0000-4000-8000-0000000009aa", role: "student", full_name: "Bekzod", email: null, student_id: classmate.id });
  return { w, g, debate, peer };
}

describe("debates: lecturer flow", () => {
  it("creates a draft that students cannot see, then opens it for the target group only", async () => {
    const { w, debate } = await setup();
    expect(debate.status).toBe("draft");
    expect(debate.code).toMatch(/^DEB-\d{4}$/);
    await expect(getDebateBoard(w.student1, debate.id, w.repo)).rejects.toSatisfy((e: unknown) => (e as AppError).code === "not_found");
    await setDebateStatus(w.lecturer, debate.id, "open");
    const board = await getDebateBoard(w.student1, debate.id, w.repo);
    expect(board.debate.status).toBe("open");
    expect((await listDebatesForStudent(w.student1)).map((r) => r.debate.id)).toContain(debate.id);
    // student2 is in LAW-102: not targeted
    await expect(getDebateBoard(w.student2, debate.id, w.repo)).rejects.toSatisfy((e: unknown) => (e as AppError).code === "not_found");
    expect((await listDebatesForStudent(w.student2)).map((r) => r.debate.id)).not.toContain(debate.id);
  });

  it("validates input, follows the status flow and refuses student access to staff functions", async () => {
    const { w, debate } = await setup();
    await expect(createDebate(w.lecturer, { motion: "x", group_ids: [] })).rejects.toBeInstanceOf(AppError);
    await expect(setDebateStatus(w.lecturer, debate.id, "voting")).rejects.toSatisfy((e: unknown) => key(e) === "debates.badTransition");
    await expect(createDebate(w.student1, { motion: "Students cannot create debates", group_ids: [] })).rejects.toSatisfy((e: unknown) => (e as AppError).code === "forbidden");
    await expect(setDebateStatus(w.student1, debate.id, "open")).rejects.toSatisfy((e: unknown) => (e as AppError).code === "forbidden");
    await expect(listDebates(w.student1)).rejects.toBeInstanceOf(AppError);
  });

  it("assigns sides at random but balanced, and assigned students cannot switch", async () => {
    const { w, debate } = await setup();
    await setDebateStatus(w.lecturer, debate.id, "open");
    await joinDebate(w.student1, debate.id, "pro");
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const r = await assignSides(w.lecturer, debate.id, "fill", rnd);
    // LAW-101 has 5 active students: student1 keeps "pro", 4 more are dealt
    expect(r.placed).toBe(4);
    expect(Math.abs(r.pro - r.con)).toBeLessThanOrEqual(1);
    const parts = await w.repo.list("debate_participants", { eq: { debate_id: debate.id } });
    expect(parts).toHaveLength(5);
    expect(parts.find((p) => p.student_id === w.student1.user.student_id)).toMatchObject({ side: "pro", assigned_by_lecturer: false });
    const all = await assignSides(w.lecturer, debate.id, "all", rnd);
    expect(all.placed).toBe(5);
    const mine = (await w.repo.list("debate_participants", { eq: { debate_id: debate.id, student_id: w.student1.user.student_id! } }))[0];
    expect(mine.assigned_by_lecturer).toBe(true);
    const other = mine.side === "pro" ? "con" : "pro";
    await expect(joinDebate(w.student1, debate.id, other)).rejects.toSatisfy((e: unknown) => key(e) === "debates.sideAssigned");
  });
});

describe("debates: students", () => {
  it("join a side, post arguments and rebut only the other side; the side locks after posting", async () => {
    const { w, debate, peer } = await setup();
    await setDebateStatus(w.lecturer, debate.id, "open");
    await expect(postArgument(w.student1, debate.id, { body: "Before choosing a side" })).rejects.toSatisfy((e: unknown) => key(e) === "debates.chooseSideFirst");
    await joinDebate(w.student1, debate.id, "con");
    await joinDebate(w.student1, debate.id, "pro"); // switching is fine before posting
    const a = await postArgument(w.student1, debate.id, { body: "Lawful access protects victims of serious crime." });
    expect(a).toMatchObject({ side: "pro", kind: "argument" });
    await expect(joinDebate(w.student1, debate.id, "con")).rejects.toSatisfy((e: unknown) => key(e) === "debates.sideLocked");
    await expect(postArgument(w.student1, debate.id, { body: "ok" })).rejects.toSatisfy((e: unknown) => key(e) === "debates.argumentTooShort");

    await joinDebate(peer, debate.id, "con");
    const r = await postArgument(peer, debate.id, { body: "A backdoor for one is a backdoor for all.", reply_to: a.id });
    expect(r).toMatchObject({ side: "con", kind: "rebuttal", reply_to: a.id });
    await expect(postArgument(w.student1, debate.id, { body: "Rebutting my own side", reply_to: a.id })).rejects.toSatisfy((e: unknown) => key(e) === "debates.rebutOtherSide");

    const board = await getDebateBoard(w.student1, debate.id, w.repo);
    expect(board.mySide).toBe("pro");
    expect(board.canSwitch).toBe(false);
    expect(board.arguments.map((x) => [x.side, x.mine, x.author])).toEqual([
      ["pro", true, ""],
      ["con", false, "Bekzod A."],
    ]);
    expect(board.sides).toEqual({ pro: 1, con: 1 });
    expect(board.roster).toEqual([]); // students never get the roster
  });

  it("cannot argue outside the open phase; vote once while voting, and see totals only after closing", async () => {
    const { w, debate, peer } = await setup();
    await setDebateStatus(w.lecturer, debate.id, "open");
    await joinDebate(w.student1, debate.id, "pro");
    await expect(castVote(w.student1, debate.id, "pro")).rejects.toSatisfy((e: unknown) => key(e) === "debates.votingClosed");
    await setDebateStatus(w.lecturer, debate.id, "voting");
    await expect(postArgument(w.student1, debate.id, { body: "Too late for arguments" })).rejects.toSatisfy((e: unknown) => key(e) === "debates.notOpen");
    await castVote(w.student1, debate.id, "pro");
    await castVote(w.student1, debate.id, "con"); // changes the vote, does not add one
    await castVote(peer, debate.id, "con");
    expect(await w.repo.list("debate_votes", { eq: { debate_id: debate.id } })).toHaveLength(2);

    const during = await getDebateBoard(w.student1, debate.id, w.repo);
    expect(during.myVote).toBe("con");
    expect(during.votes).toEqual({ cast: 2, pro: null, con: null });
    const staff = await getDebateBoard(w.lecturer, debate.id, null);
    expect(staff.votes).toEqual({ cast: 2, pro: 0, con: 2 });

    await setDebateStatus(w.lecturer, debate.id, "closed");
    const after = await getDebateBoard(w.student1, debate.id, w.repo);
    expect(after.votes).toEqual({ cast: 2, pro: 0, con: 2 });
    await expect(castVote(w.student1, debate.id, "pro")).rejects.toSatisfy((e: unknown) => key(e) === "debates.votingClosed");
  });

  it("hidden arguments disappear for classmates but stay visible to their author and the lecturer", async () => {
    const { w, debate, peer } = await setup();
    await setDebateStatus(w.lecturer, debate.id, "open");
    await joinDebate(peer, debate.id, "con");
    const a = await postArgument(peer, debate.id, { body: "An off-topic remark that the lecturer hides." });
    await moderateArgument(w.lecturer, a.id, { hidden: true });
    await expect(moderateArgument(w.student1, a.id, { hidden: false })).rejects.toBeInstanceOf(AppError);
    expect((await getDebateBoard(w.student1, debate.id, w.repo)).arguments).toHaveLength(0);
    expect((await getDebateBoard(peer, debate.id, w.repo)).arguments.map((x) => x.hidden)).toEqual([true]);
    expect((await getDebateBoard(w.lecturer, debate.id, null)).arguments[0].author).toBe("Bekzod Aliyev");
  });

  it("without the privileged reader a student still gets the debate, but no names or totals", async () => {
    const { w, debate, peer } = await setup();
    await setDebateStatus(w.lecturer, debate.id, "open");
    await joinDebate(peer, debate.id, "con");
    await postArgument(peer, debate.id, { body: "Argument written by a classmate." });
    const board = await getDebateBoard(w.student1, debate.id, null);
    expect(board.full).toBe(false);
    expect(board.sides).toBeNull();
    expect(board.votes).toBeNull();
    expect(board.arguments[0].author).toBe("—");
  });
});

describe("debates: demo data and helpers", () => {
  it("seeds a debate in every state, with drafts hidden from students", async () => {
    const w = await world();
    const all = await listDebates(w.lecturer);
    expect(new Set(all.map((r) => r.debate.status))).toEqual(new Set(["draft", "open", "voting", "closed"]));
    const s1 = (await listDebatesForStudent(w.student1)).map((r) => r.debate.status).sort();
    expect(s1).toEqual(["closed", "open"]);
    const s2 = (await listDebatesForStudent(w.student2)).map((r) => r.debate.status);
    expect(s2).toEqual(["voting"]);
    const open = all.find((r) => r.debate.status === "open")!;
    const board = await getDebateBoard(w.student1, open.debate.id, w.repo);
    expect(board.mySide).toBeNull(); // the demo student can still choose
    expect(board.arguments.length).toBeGreaterThanOrEqual(4);
  });

  it("shortens names for classmates", () => {
    expect(shortName("Aziza Tursunova")).toBe("Aziza T.");
    expect(shortName("Aziza Tursunova (fictional)")).toBe("Aziza T.");
    expect(shortName("Madonna")).toBe("Madonna");
    expect(shortName(null)).toBe("—");
  });
});
