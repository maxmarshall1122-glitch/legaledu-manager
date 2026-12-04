import type { Ctx } from "@/lib/services/core";
import { createDebate, setDebateStatus } from "@/lib/services/debates";
import type { DebateSide } from "@/lib/types";

/**
 * FICTIONAL classroom debates: one open (the demo student can still pick a
 * side), one in voting, one closed with results and one draft.
 */
export async function seedDebates({ ctx, groups, subjects, students, now }: { ctx: Ctx; groups: Record<string, string>; subjects: Record<string, string>; students: Record<string, string>; now: Date }) {
  const { repo } = ctx;
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const join = async (debateId: string, code: string, side: DebateSide, assigned = false) =>
    repo.insert("debate_participants", { debate_id: debateId, student_id: students[code], side, assigned_by_lecturer: assigned });
  const say = async (debateId: string, code: string, side: DebateSide, body: string, minutesAgo: number, extra: { reply_to?: string; highlighted?: boolean } = {}) =>
    repo.insert("debate_arguments", {
      debate_id: debateId,
      student_id: students[code],
      side,
      kind: extra.reply_to ? "rebuttal" : "argument",
      reply_to: extra.reply_to ?? null,
      body,
      highlighted: extra.highlighted ?? false,
      hidden: false,
      created_at: ago(minutesAgo),
    });
  const vote = (debateId: string, code: string, side: DebateSide) => repo.insert("debate_votes", { debate_id: debateId, student_id: students[code], side });

  // 1) Open, right now, for LAW-101 and LAW-201.
  const open = await createDebate(ctx, {
    motion: "Ijtimoiy tarmoqlarda anonim akkauntlar taqiqlanishi kerak",
    description: "Toʻqima vaziyat: tuhmat va kiberbulling holatlari koʻpaygan. Davlat har bir akkauntni shaxsni tasdiqlovchi hujjatga bogʻlashni taklif qilmoqda. Soʻz erkinligi va xavfsizlik oʻrtasidagi muvozanat qanday boʻlishi kerak?",
    subject_id: subjects.CYBER,
    language: "uz",
    speaking_seconds: 90,
    group_ids: [groups["LAW-101"], groups["LAW-201"]],
    open_now: true,
  });
  await repo.update("debates", open.id, { opened_at: ago(25) });
  await join(open.id, "DEMO-24-0002", "pro");
  await join(open.id, "DEMO-24-0003", "con");
  await join(open.id, "DEMO-24-0004", "pro");
  await join(open.id, "DEMO-24-0005", "con");
  await join(open.id, "DEMO-23-0011", "con");
  const p1 = await say(open.id, "DEMO-24-0002", "pro", "Anonimlik jazosizlikni keltirib chiqaradi: tuhmat qilgan shaxsni topish uchun tergov oylab choʻziladi. Akkauntni shaxsga bogʻlash javobgarlikni muqarrar qiladi.", 18);
  await say(open.id, "DEMO-24-0003", "con", "Anonimlik — jurnalistlar va xabar beruvchilar (whistleblower) uchun himoya. Taqiq ularni jim qoldiradi, huquqbuzarlarni esa toʻxtatmaydi: ular boshqa davlat platformalariga oʻtib ketadi.", 15, { highlighted: true });
  await say(open.id, "DEMO-24-0005", "con", "Yagona bazada millionlab shaxsiy hujjatlar saqlanadi — bu maʼlumotlar sizib chiqishi xavfini keskin oshiradi.", 12);
  await say(open.id, "DEMO-24-0005", "con", "Qonunda allaqachon sud qarori bilan foydalanuvchi maʼlumotlarini soʻrash tartibi bor. Muammo — taqiq yoʻqligida emas, ijroning sekinligida.", 6, { reply_to: p1.id });
  await say(open.id, "DEMO-24-0004", "pro", "Bank va telekom xizmatlarida shaxsni tasdiqlash odatiy hol. Platforma ommaga ochiq soʻz aytish imkonini beradi — demak, masʼuliyat ham boʻlishi kerak.", 4);

  // 2) Voting, for LAW-102.
  const voting = await createDebate(ctx, {
    motion: "Platforms should be liable for illegal content posted by their users",
    description: "Fictional scenario: a video platform hosted defamatory videos for weeks after users reported them.",
    subject_id: subjects["LEGAL-ENG"],
    language: "en",
    pro_label: "Liable",
    con_label: "Not liable",
    speaking_seconds: 120,
    group_ids: [groups["LAW-102"]],
    open_now: true,
  });
  await repo.update("debates", voting.id, { opened_at: ago(60 * 26) });
  await join(voting.id, "DEMO-24-0007", "pro", true);
  await join(voting.id, "DEMO-24-0008", "con", true);
  await say(voting.id, "DEMO-24-0007", "pro", "A platform that profits from engagement must also carry the cost of the harm it amplifies. Notice-and-takedown without deadlines is not enough.", 60 * 25, { highlighted: true });
  await say(voting.id, "DEMO-24-0008", "con", "Strict liability would push platforms to remove lawful speech just to be safe. Liability should start only after a valid notice is ignored.", 60 * 25 - 5);
  await setDebateStatus(ctx, voting.id, "voting");
  await vote(voting.id, "DEMO-24-0007", "pro");

  // 3) Closed, with results, for LAW-101 (the demo student took part).
  const closed = await createDebate(ctx, {
    motion: "Kichik fuqarolik nizolarini sunʼiy intellekt hal qilishiga ruxsat berilsin",
    subject_id: subjects.JUDICIAL,
    language: "uz",
    speaking_seconds: 120,
    group_ids: [groups["LAW-101"]],
    open_now: true,
  });
  await repo.update("debates", closed.id, { opened_at: ago(60 * 24 * 7) });
  await join(closed.id, "DEMO-24-0001", "pro");
  await join(closed.id, "DEMO-24-0002", "con");
  await join(closed.id, "DEMO-24-0003", "pro");
  await say(closed.id, "DEMO-24-0001", "pro", "Kichik nizolar sudlarni band qiladi. SI bir xil holatlarda bir xil qaror chiqaradi va fuqaro shikoyat qilish huquqini saqlab qoladi.", 60 * 24 * 7 - 10, { highlighted: true });
  await say(closed.id, "DEMO-24-0002", "con", "Odil sudlov — faqat natija emas, tinglanish huquqi ham. Algoritm qarorining sababini tushuntirib bera olmasa, bu huquq buziladi.", 60 * 24 * 7 - 14);
  await setDebateStatus(ctx, closed.id, "voting");
  for (const [code, side] of [
    ["DEMO-24-0001", "pro"],
    ["DEMO-24-0002", "con"],
    ["DEMO-24-0003", "pro"],
    ["DEMO-24-0004", "pro"],
    ["DEMO-24-0005", "con"],
  ] as const)
    await vote(closed.id, code, side);
  await setDebateStatus(ctx, closed.id, "closed");
  await repo.update("debates", closed.id, { closed_at: ago(60 * 24 * 7 - 40) });

  // 4) Draft, not visible to students yet.
  await createDebate(ctx, {
    motion: "Elektron raqamli imzo barcha shartnomalarda qoʻlda qoʻyilgan imzo bilan teng kuchga ega boʻlishi kerak",
    subject_id: subjects.CYBER,
    language: "uz",
    speaking_seconds: 120,
    group_ids: [groups["LAW-201"]],
  });
}
