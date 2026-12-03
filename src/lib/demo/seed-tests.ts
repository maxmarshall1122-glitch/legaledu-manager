import type { Ctx } from "@/lib/services/core";
import { answerQuestion, reportViolation, startAttempt, type EngineDeps, type StepResult } from "@/lib/tests/engine";
import { createTest, gradeOpenAnswer, importQuestions, setResultsReleased, setTestStatus } from "@/lib/tests/manage";
import { saveTerm } from "@/lib/tests/plan";
import { DEFAULT_TIME_LIMITS, MINI_TEST_MAX_SCORE } from "@/lib/tests/rules";
import type { TestQuestion, ViolationKind } from "@/lib/types";

/**
 * FICTIONAL mini-test demo data: the semester, questions, answers, results and
 * rule violations below are invented to show how the module works. The
 * questions are generic teaching examples, not anyone's real exam bank.
 */

/** Small seeded PRNG so every demo instance built on the same day gets the same draws. */
function seededRandom(seed: number) {
  let s = seed >>> 0;
  return (maxExclusive: number) => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * maxExclusive);
  };
}

const TF_UZ = ["Toʻgʻri", "Notoʻgʻri"];

/** Compact format of the original HTML test: t = topic, y = type, q = question, o = options, a = correct, c = case text. */
const CYBER_BANK = {
  topics: { "1": "Kiberhuquq asoslari", "2": "Shaxsga doir maʼlumotlar", "3": "Kazuslar" },
  questions: [
    {
      t: 1,
      y: "s",
      q: "Kiberhuquq asosan qaysi munosabatlarni tartibga soladi?",
      o: ["Axborot-kommunikatsiya texnologiyalaridan foydalanish bilan bogʻliq munosabatlarni", "Faqat yer munosabatlarini", "Faqat oilaviy munosabatlarni", "Faqat mehnat munosabatlarini"],
      a: [0],
    },
    {
      t: 1,
      y: "s",
      q: "Quyidagilardan qaysi biri kiberxavfsizlik tahdidiga misol boʻladi?",
      o: ["Fishing — soxta xat orqali parolni qoʻlga kiritish", "Kompyuterni qayta yoqish", "Matnni nusxalash", "Brauzer tilini oʻzgartirish"],
      a: [0],
    },
    {
      t: 1,
      y: "m",
      q: "Kuchli parolning belgilarini tanlang (bir nechta javob).",
      o: ["Uzun boʻladi", "Harf, raqam va belgilarni aralashtiradi", "Faqat tugʻilgan sanadan iborat boʻladi", "Barcha saytlarda bir xil boʻladi"],
      a: [0, 1],
    },
    { t: 1, y: "tf", q: "Ikki bosqichli autentifikatsiya akkaunt himoyasini kuchaytiradi.", o: TF_UZ, a: [0] },
    {
      t: 2,
      y: "s",
      q: "Quyidagilardan qaysi biri shaxsga doir maʼlumot hisoblanadi?",
      o: ["Fuqaroning ismi-sharifi va telefon raqami", "Shahardagi oʻrtacha havo harorati", "Valyuta kursi", "Daryoning nomi"],
      a: [0],
    },
    {
      t: 2,
      y: "m",
      q: "Shaxsga doir maʼlumotlarni qayta ishlashda odatda qaysi tamoyillarga amal qilinadi? (bir nechta javob)",
      o: ["Maqsadga muvofiqlik", "Maʼlumotlarning minimalligi", "Maʼlumotlarni cheklovsiz tarqatish", "Xavfsiz saqlash"],
      a: [0, 1, 3],
    },
    { t: 2, y: "tf", q: "Maʼlumot egasining roziligi shaxsga doir maʼlumotlarni qayta ishlash asoslaridan biridir.", o: TF_UZ, a: [0] },
    {
      t: 2,
      y: "s",
      q: "Maʼlumotlar sizib chiqqanda operator birinchi navbatda nima qilishi kerak?",
      o: ["Hodisani qayd etib, oqibatlarini cheklash choralarini koʻrishi", "Hech narsa qilmasligi", "Barcha maʼlumotlarni ommaga eʼlon qilishi", "Saytni yopib, mijozlarga xabar bermasligi"],
      a: [0],
    },
    {
      t: 3,
      y: "c",
      c: "«Alfa» MChJ (toʻqima) onlayn doʻkoni mijozlarning telefon raqamlarini ularning roziligisiz reklama kompaniyasiga sotdi. Mijozlardan biri shikoyat bilan murojaat qildi.",
      q: "«Alfa» MChJ harakatiga qanday huquqiy baho beriladi?",
      o: ["Shaxsga doir maʼlumotlarni qonunga xilof ravishda uchinchi shaxsga berish", "Qonuniy marketing faoliyati", "Faqat mijozning aybi", "Huquqiy oqibati yoʻq axloqiy masala"],
      a: [0],
    },
    {
      t: 3,
      y: "co",
      c: "Talaba B. (toʻqima) universitet tizimiga kursdoshi E.ning paroli bilan kirib, uning baholarini koʻrdi va skrinshotini ijtimoiy tarmoqqa joyladi.",
      q: "Vaziyatni huquqiy jihatdan tahlil qiling: qanday huquqbuzarlik belgilari bor, kimning qaysi huquqlari buzilgan va qanday choralar koʻrilishi mumkin?",
      seconds: 300,
    },
  ],
};

const FIN_BANK = {
  topics: { "1": "Moliyaviy faoliyat asoslari", "2": "Soliq munosabatlari" },
  questions: [
    {
      t: 1,
      y: "s",
      q: "Davlat byudjeti — bu ...",
      o: ["davlatning maʼlum davrga moʻljallangan daromad va xarajatlari rejasi", "xususiy bankning yillik foydasi", "fuqaroning shaxsiy jamgʻarmasi", "ikki tadbirkor oʻrtasidagi shartnoma"],
      a: [0],
    },
    { t: 1, y: "tf", q: "Soliqlar davlat byudjeti daromadlarining asosiy manbalaridan biridir.", o: TF_UZ, a: [0] },
    { t: 1, y: "m", q: "Soliq elementlarini tanlang (bir nechta javob).", o: ["Soliq obyekti", "Soliq stavkasi", "Soliq toʻlovchi", "Bankning logotipi"], a: [0, 1, 2] },
    {
      t: 2,
      y: "s",
      q: "Soliq toʻlovchining asosiy majburiyati qaysi?",
      o: ["Soliqni belgilangan muddatda va miqdorda toʻlash", "Soliq stavkasini oʻzi belgilash", "Soliq organini tugatish", "Byudjetni tasdiqlash"],
      a: [0],
    },
    { t: 2, y: "tf", q: "Soliq imtiyozi soliq toʻlovchining soliq yukini kamaytiradi.", o: TF_UZ, a: [0] },
    {
      t: 2,
      y: "c",
      c: "Tadbirkor S. (toʻqima) choraklik soliq hisobotini muddatidan 20 kun kech topshirdi va soliqni ham kech toʻladi.",
      q: "Bu holatda qanday huquqiy oqibat yuzaga kelishi mumkin?",
      o: ["Kechiktirilgan kunlar uchun penya hisoblanishi va javobgarlik choralari", "Hech qanday oqibat boʻlmaydi", "Tadbirkor soliqdan butunlay ozod qilinadi", "Soliq organi tadbirkorni mukofotlaydi"],
      a: [0],
    },
    {
      t: 2,
      y: "co",
      c: "«Beta» davlat muassasasi (toʻqima) yil oxirida foydalanilmay qolgan byudjet mablagʻlarini smetada nazarda tutilmagan xarajatlarga sarflamoqchi.",
      q: "Vaziyatni byudjet mablagʻlaridan maqsadli foydalanish tamoyili nuqtai nazaridan tahlil qiling. Qanday muammo bor va u qanday hal qilinishi kerak?",
      seconds: 300,
    },
  ],
};

/** English test: topics given as plain labels (no numeric keys). */
const ADMIN_BANK = {
  questions: [
    {
      t: "1. Administrative acts",
      y: "s",
      q: "An administrative act is typically…",
      o: ["a decision of a public authority applying the law to an individual case", "a private contract between two companies", "a verdict in a criminal case", "a statute adopted by parliament"],
      a: [0],
    },
    { t: "1. Administrative acts", y: "tf", q: "A person affected by an administrative act usually has the right to challenge it.", o: ["True", "False"], a: [0] },
    { t: "1. Administrative acts", y: "m", q: "Which of these are common principles of administrative procedure?", o: ["Legality", "The right to be heard", "Arbitrariness", "Reasoned decisions"], a: [0, 1, 3] },
    {
      t: "2. Case",
      y: "c",
      c: "A fictional municipality refused a café owner's permit application without giving any reasons.",
      q: "Which principle did the municipality most clearly fail to observe?",
      o: ["The duty to give reasons", "Freedom of contract", "The presumption of innocence", "Tax neutrality"],
      a: [0],
    },
  ],
};

type Move = "correct" | "wrong" | { text: string } | { violation: ViolationKind };

export async function seedMiniTests(o: {
  /** Lecturer context. */
  ctx: Ctx;
  subjects: Record<string, string>;
  groups: Record<string, string>;
  /** student_code → student id */
  students: Record<string, string>;
  iso: (offsetDays: number, hour?: number, minute?: number) => string;
}) {
  const { ctx, subjects, groups, students, iso } = o;
  const repo = ctx.repo;
  let clock = new Date(iso(0, 9, 0));
  const deps: EngineDeps = { sys: repo, now: () => clock, random: seededRandom(0x1e6a1) };

  // The semester is split into 3-week windows; the current window is the first one.
  await saveTerm(ctx, null, { name: "2026–2027 oʻquv yili, kuzgi semestr (demo)", starts_on: iso(-10).slice(0, 10), ends_on: iso(95).slice(0, 10) });

  const make = async (p: { title: string; subject: string; group: string; language: "uz" | "en"; description: string; opens: string; closes: string; perTopic: number | null; bank: object; count: number }) => {
    const test = await createTest(ctx, {
      title: p.title,
      subject_id: subjects[p.subject],
      group_ids: [groups[p.group]],
      description: p.description,
      language: p.language,
      opens_at: p.opens,
      closes_at: p.closes,
      per_topic: p.perTopic,
      max_score: MINI_TEST_MAX_SCORE,
      time_limits: DEFAULT_TIME_LIMITS,
      max_violations: 3,
      lens_mode: true,
      require_fullscreen: true,
      show_score_immediately: true,
    });
    const imported = await importQuestions(ctx, test.id, JSON.stringify(p.bank), "append");
    if (imported.imported !== p.count) throw new Error(`Demo seed: ${p.title} imported ${imported.imported}/${p.count} questions`);
    await setTestStatus(ctx, test.id, "published");
    return test;
  };

  /** Students who sat a test online have a portal account (fictional, demo mode has no passwords for them). */
  const studentCtx = async (code: string): Promise<Ctx> => {
    const st = await repo.get("students", students[code]);
    if (!st) throw new Error(`Demo seed: unknown student ${code}`);
    let profileId = st.profile_id;
    if (!profileId) {
      profileId = (await repo.insert("profiles", { full_name: st.full_name, role: "student", locale: "uz", email: st.email })).id;
      await repo.update("students", st.id, { profile_id: profileId });
    }
    return { ...ctx, user: { id: profileId, role: "student", full_name: st.full_name, email: st.email, student_id: st.id } };
  };

  /** Plays one attempt through the real engine with a simulated clock. */
  const sit = async (testId: string, code: string, startAt: string, move: (q: TestQuestion) => Move) => {
    const sctx = await studentCtx(code);
    clock = new Date(startAt);
    const started = await startAttempt(sctx, deps, testId, { agreed: true, userAgent: "Demo browser (fictional)" });
    let step: StepResult = started.step;
    while (step.kind === "question") {
      const view = step.question;
      clock = new Date(clock.getTime() + 25_000);
      const item = (await repo.list("test_attempt_items", { eq: { attempt_id: started.attemptId } })).find((i) => i.position === view.position);
      const q = item && (await repo.get("test_questions", item.question_id));
      if (!item || !q) throw new Error("Demo seed: attempt item missing");
      const m = move(q);
      if (typeof m === "object" && "violation" in m) {
        await reportViolation(sctx, deps, started.attemptId, started.nonce, m.violation, null);
        // Rows get the real clock; show the simulated time in the violations log.
        for (const v of await repo.list("test_violations", { eq: { attempt_id: started.attemptId } })) await repo.update("test_violations", v.id, { created_at: clock.toISOString() });
        return started.attemptId;
      }
      let answer: { choices?: number[]; text?: string };
      if (typeof m === "object") answer = { text: m.text };
      else {
        const shown = item.option_order.map((orig, i) => ({ orig, i }));
        answer = { choices: m === "correct" ? shown.filter((x) => q.correct.includes(x.orig)).map((x) => x.i) : [shown.find((x) => !q.correct.includes(x.orig))?.i ?? 0] };
      }
      step = await answerQuestion(sctx, deps, started.attemptId, started.nonce, view.position, answer);
    }
    return started.attemptId;
  };

  const gradeOpen = async (attemptId: string, points: number, comment: string) => {
    for (const item of await repo.list("test_attempt_items", { eq: { attempt_id: attemptId } })) {
      const q = await repo.get("test_questions", item.question_id);
      if (q?.type === "case_open") await gradeOpenAnswer(ctx, item.id, points, comment);
    }
  };

  /** Answers everything correctly except the listed prompts; writes `text` for open cases. */
  const answers =
    (text: string, wrongPrompts: string[] = []) =>
    (q: TestQuestion): Move =>
      q.type === "case_open" ? { text } : wrongPrompts.some((w) => q.prompt.startsWith(w)) ? "wrong" : "correct";
  const breakRule =
    (kind: ViolationKind) =>
    (q: TestQuestion): Move =>
      q.type === "case_open" ? { text: "…" } : { violation: kind };

  // 1) Financial law, LAW-201 — held 8 days ago, closed, results released.
  const fin = await make({
    title: "Moliya huquqi: 1-mini-test (demo)",
    subject: "FIN",
    group: "LAW-201",
    language: "uz",
    description: "Toʻqima demo test: 1–2-mavzular va kazuslar.",
    opens: iso(-8, 4, 0),
    closes: iso(-8, 13, 0),
    perTopic: null,
    bank: FIN_BANK,
    count: 7,
  });
  const otabek = await sit(
    fin.id,
    "DEMO-23-0010",
    iso(-8, 5, 0),
    answers("Mablagʻlar smetada belgilangan maqsadlarga sarflanishi shart. Smetani oʻzgartirish uchun vakolatli organning ruxsati kerak; aks holda bu byudjet intizomining buzilishi boʻladi va mablagʻlar byudjetga qaytariladi. (Toʻqima javob.)"),
  );
  await gradeOpen(otabek, 4, "Asosiy muammo toʻgʻri aniqlangan; normaga havola yetishmaydi.");
  await sit(fin.id, "DEMO-23-0011", iso(-8, 5, 5), breakRule("window_blur"));
  const sevara = await sit(
    fin.id,
    "DEMO-23-0011",
    iso(-8, 5, 20),
    answers("Mablagʻni boshqa maqsadga sarflash mumkin emas, avval ruxsat olish kerak. (Toʻqima javob.)", ["Soliq elementlarini", "Bu holatda"]),
  );
  await gradeOpen(sevara, 2.5, "Javob juda qisqa: oqibatlar va hal qilish tartibini yoritib bering.");
  await sit(fin.id, "DEMO-23-0012", iso(-8, 6, 0), breakRule("tab_hidden"));
  await sit(fin.id, "DEMO-23-0012", iso(-8, 6, 10), breakRule("fullscreen_exit"));
  await sit(fin.id, "DEMO-23-0012", iso(-8, 6, 20), breakRule("devtools"));
  await setTestStatus(ctx, fin.id, "closed");
  await setResultsReleased(ctx, fin.id, true);

  // 2) Cyber law, LAW-101 — open now. The demo student Aziza Tursunova and Bekzod Aliyev
  //    (no account yet: demo "Sign in with Google" links him) have not started.
  const cyber = await make({
    title: "Kiberhuquq: 1-mini-test (demo)",
    subject: "CYBER",
    group: "LAW-101",
    language: "uz",
    description: "Toʻqima demo test. Har mavzudan 2 ta savol, jumladan 2 ta kazus (biri yozma).",
    opens: iso(-1, 4, 0),
    closes: iso(6, 13, 0),
    perTopic: 2,
    bank: CYBER_BANK,
    count: 10,
  });
  await sit(
    cyber.id,
    "DEMO-24-0005",
    iso(-1, 6, 0),
    answers("B. kursdoshining parolidan ruxsatsiz foydalangan va uning shaxsga doir maʼlumotlarini (baholarini) tarqatgan. E.ning shaxsiy hayoti daxlsizligi buzilgan. Universitet akkauntni bloklashi, intizomiy choralar koʻrishi, E. esa zararni qoplashni talab qilishi mumkin. (Toʻqima javob.)", ["Kuchli parolning"]),
  );
  const gulnora = await sit(
    cyber.id,
    "DEMO-24-0004",
    iso(-1, 7, 30),
    answers("Bu ruxsatsiz kirish. Skrinshotni oʻchirish kerak. (Toʻqima javob.)", ["Quyidagilardan qaysi biri kiber", "Maʼlumotlar sizib"]),
  );
  await gradeOpen(gulnora, 2, "Huquqbuzarlik toʻgʻri nomlangan, lekin qaysi huquqlar buzilgani va javobgarlik koʻrsatilmagan.");
  await sit(cyber.id, "DEMO-24-0003", iso(0, 4, 0), breakRule("tab_hidden"));

  // 3) Administrative law, LAW-102 — published, opens in 5 days.
  await make({
    title: "Administrative law: mini-test 1 (demo)",
    subject: "ADMIN",
    group: "LAW-102",
    language: "en",
    description: "Fictional demo test in English.",
    opens: iso(5, 4, 0),
    closes: iso(5, 13, 0),
    perTopic: null,
    bank: ADMIN_BANK,
    count: 4,
  });
}
