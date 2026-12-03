import type { Locale } from "@/lib/types";

export interface GuideSection {
  id: string;
  audience: "all" | "staff";
  title: string;
  intro?: string;
  points: string[];
}

const uz: GuideSection[] = [
  {
    id: "mini-tests",
    audience: "all",
    title: "Mini-testlar (40 ball)",
    intro: "Har bir fan va guruh uchun semestr davomida kamida har 3 haftada bitta 40 ballik mini-test oʻtkaziladi.",
    points: [
      "Savollar serverda saqlanadi; brauzerga bir vaqtda faqat bitta savol yuboriladi. Javob kalitlari brauzerga hech qachon yuborilmaydi.",
      "Har bir talaba har mavzudan tasodifiy savollar oladi; savollar tartibi va variantlar tartibi ham aralashtiriladi.",
      "Har bir savolning oʻz vaqti bor (masalan: bitta javobli — 60 s, koʻp javobli — 90 s, toʻgʻri/notoʻgʻri — 45 s, kazus — 120 s, yozma kazus — 600 s). Vaqtni server oʻlchaydi; kech yuborilgan javob hisoblanmaydi.",
      "Faqat oldinga yurish mumkin: oldingi savolga qaytib, javobni oʻzgartirib boʻlmaydi.",
      "Ball 40 ballik shkalaga oʻtkaziladi; 5 ballik baho: 86% va undan yuqori — 5, 71% — 4, 56% — 3, qolgani — 2.",
      "Har bir talaba testni bir marta yakunlaydi. Qayta topshirishga faqat oʻqituvchi ruxsat beradi.",
    ],
  },
  {
    id: "anti-cheat",
    audience: "all",
    title: "Koʻchirmachilikka qarshi choralar",
    points: [
      "Test toʻliq ekran rejimida oʻtadi. Toʻliq ekrandan chiqilsa, 5 soniya ichida qaytish kerak, aks holda bu qoidabuzarlik hisoblanadi.",
      "Boshqa oyna yoki varaqqa oʻtish, brauzerni kichraytirish, «Orqaga» tugmasi, sahifani yangilash, testni ikkinchi oynada ochish, dasturchi vositalari (F12), ekran surati (PrintScreen) va chop etish (Ctrl+P) qoidabuzarlik deb qayd etiladi.",
      "Qoidabuzarlik boʻlsa, urinish bekor qilinadi va talaba yangi tasodifiy savollar bilan qaytadan boshlaydi. Ruxsat etilgan sondan (odatda 3) oshsa, talaba bloklanadi; blokni faqat oʻqituvchi ochadi.",
      "Nusxalash, qoʻyish (paste), oʻng tugma menyusi va matnni belgilash oʻchirilgan. Yozma kazus javobiga matn qoʻyib boʻlmaydi.",
      "«Linza» rejimi: savol matni sahifa matni sifatida emas, rasm (canvas) sifatida chiziladi va faqat sichqoncha (telefonda — barmoq bosilgan joy) atrofidagi tor qatorgina aniq koʻrinadi. Ekrandan surat olinsa ham, butun savol koʻrinmaydi.",
      "Ekranda talabaning ismi, ID raqami va vaqti yozilgan suv belgisi harakatlanib turadi.",
      "Har bir urinish faqat uni boshlagan brauzer varagʻida davom etadi (maxfiy token). Hamma harakatlar va qoidabuzarliklar vaqti bilan oʻqituvchiga koʻrinadi.",
    ],
  },
  {
    id: "limits",
    audience: "all",
    title: "Halol ogohlantirish: nimani aniqlab boʻlmaydi",
    points: [
      "Brauzer ikkinchi qurilmani (telefon), qogʻozdagi konspektni yoki yoningizdagi odamni koʻra olmaydi. Bunday holatlar uchun auditoriyada nazorat zarur.",
      "Brauzerdagi aniqlash (oyna almashtirish, F12 va hokazo) ehtimoliy tekshiruvdir; texnik bilimga ega odam baʼzilarini chetlab oʻtishi mumkin. Shuning uchun asosiy himoya serverda: bitta-bitta savol, server vaqti, tasodifiy savollar va javob kalitining yashirinligi.",
      "Tizim talabani avtomatik «koʻchirdi» deb ayblamaydi va bahoni avtomatik pasaytirmaydi: qoidabuzarliklar va oʻxshashlik koʻrsatkichlari oʻqituvchi qaror qabul qilishi uchun maʼlumot xolos.",
    ],
  },
  {
    id: "kazus",
    audience: "all",
    title: "Kazuslar",
    points: [
      "«Kazus (test)» — vaziyat matni va bir yoki bir nechta toʻgʻri variantli savol; avtomatik baholanadi.",
      "«Kazus (yozma)» — talaba vaziyatni yozma tahlil qiladi; javobni oʻqituvchi qoʻlda baholaydi va izoh yozadi. Baho qoʻyilgach umumiy ball qayta hisoblanadi.",
      "Kazus ham boshqa savollar kabi alohida vaqt bilan, linza rejimida va qoidabuzarliklarni kuzatgan holda oʻtadi.",
    ],
  },
  {
    id: "plan",
    audience: "staff",
    title: "Har 3 haftalik reja",
    points: [
      "«Mini-testlar → 3 haftalik reja» sahifasida semestr sanalarini kiriting. Semestr 21 kunlik oynalarga boʻlinadi; oxirida 7 kundan kam qolsa, ular oxirgi oynaga qoʻshiladi.",
      "Jadvalda har bir fan–guruh juftligi uchun holat koʻrinadi: oʻtkazildi, rejalashtirilgan (qoralama), shu oyna (hali yoʻq), oʻtkazib yuborilgan, keyingi.",
      "«Qoralamalar yaratish» tugmasi testi yoʻq har bir joriy va kelgusi oyna uchun 40 ballik qoralama test yaratadi (oynaning 3-haftasi, soat 09:00). Savollarni qoʻshib, «Eʼlon qilish»ni bosing.",
      "Dashboard va «Mini-testlar» sahifasida rejadan orqada qolish haqida ogohlantirish chiqadi.",
    ],
  },
  {
    id: "bank",
    audience: "staff",
    title: "Savollar bankini import qilish",
    points: [
      "Test sahifasida «JSON import» tugmasi orqali savollarni yuklash mumkin. Avvalgi HTML testdagi format qabul qilinadi: {\"topics\":{\"7\":\"Mavzu nomi\"},\"questions\":[{\"t\":7,\"y\":\"s\",\"q\":\"Savol\",\"o\":[\"A\",\"B\",\"C\",\"D\"],\"a\":[0]}]}.",
      "Turlar: s — bitta javob, m — bir nechta javob, tf — toʻgʻri/notoʻgʻri, c — kazus (test; \"c\" maydonida vaziyat matni), co — yozma kazus.",
      "«Har mavzudan nechta savol» sozlamasi bilan har bir talabaga bankdan tasodifiy tanlov beriladi.",
      "Javob kalitli fayllarni hech qachon ochiq joyga (demo sayt, umumiy chat) yuklamang.",
    ],
  },
  {
    id: "integrity",
    audience: "staff",
    title: "Yozma ishlarda halollik",
    points: [
      "Talaba ish yuklashdan oldin «Bu ishni oʻzim mustaqil bajardim» degan majburiyatni tasdiqlaydi; tasdiq vaqti saqlanadi.",
      "Har bir yuklangan fayl matnidan barmoq izi olinadi va bir topshiriqdagi ishlar oʻzaro solishtiriladi; bir xil fayllar ham aniqlanadi. Natija «Halollik» sahifasida va har bir ish sahifasida koʻrinadi.",
      "Oʻxshashlik foizi — taxminiy koʻrsatkich, plagiat haqidagi xulosa emas. Ikkala ishni oʻqib, oʻzingiz qaror qiling. Talabalar bu maʼlumotni koʻrmaydi.",
    ],
  },
  {
    id: "google",
    audience: "all",
    title: "Google akkaunt orqali kirish",
    points: [
      "Kirish sahifasida «Google orqali kirish» tugmasi bor. Talaba universitet Google pochtasi bilan kiradi.",
      "Birinchi kirishda tizim talabani pochtasi talaba kartasidagi pochta bilan mos kelgan yozuvga avtomatik bogʻlaydi (Google tasdiqlagan pochta boʻlishi shart).",
      "Administrator ruxsat etilgan domenlarni belgilashi mumkin (masalan, faqat @universitet.uz). Roʻyxatda yoʻq pochta yoki talaba kartasi topilmagan akkaunt tizimga kiritilmaydi.",
      "Demo rejimida Google oynasi faqat simulyatsiya: Googlega hech qanday maʼlumot yuborilmaydi.",
    ],
  },
];

const en: GuideSection[] = [
  {
    id: "mini-tests",
    audience: "all",
    title: "Mini-tests (40 points)",
    intro: "Every subject and group gets at least one 40-point mini-test in every 3-week window of the term.",
    points: [
      "Questions live on the server; the browser receives one question at a time. Answer keys are never sent to the browser.",
      "Each student gets random questions from every topic, in random order, with shuffled options.",
      "Every question has its own time limit (e.g. single choice 60 s, multiple choice 90 s, true/false 45 s, case 120 s, written case 600 s). The server measures time; late answers do not count.",
      "Forward only: earlier questions cannot be revisited or changed.",
      "Scores are scaled to 40 points; the 5-point grade is 86%+ → 5, 71%+ → 4, 56%+ → 3, otherwise 2.",
      "Each student completes a test once. Only the lecturer can allow a retake.",
    ],
  },
  {
    id: "anti-cheat",
    audience: "all",
    title: "Anti-cheating measures",
    points: [
      "The test runs in full screen. Leaving full screen gives 5 seconds to return; otherwise it counts as a violation.",
      "Switching to another window or tab, minimising, the Back button, reloading, opening the test in a second window, developer tools (F12), screenshots (PrintScreen) and printing (Ctrl+P) are recorded as violations.",
      "A violation cancels the attempt; the student restarts with new random questions. Beyond the allowed number (usually 3) the student is locked until the lecturer unlocks them.",
      "Copy, paste, the context menu and text selection are disabled. Text cannot be pasted into written case answers.",
      "Reading-lens mode: the question is drawn as an image (canvas), not page text, and only a narrow band around the mouse pointer (or the tapped spot on phones) is sharp. A photo of the screen never shows the whole question.",
      "A moving watermark shows the student's name, ID and the time.",
      "An attempt continues only in the browser tab that started it (secret token). All actions and violations are timestamped for the lecturer.",
    ],
  },
  {
    id: "limits",
    audience: "all",
    title: "Honest limits: what cannot be detected",
    points: [
      "A browser cannot see a second device (phone), paper notes or a person sitting nearby. Invigilation in the room is still needed for that.",
      "Browser-side detection (window switches, F12, …) is best-effort and a technical user can bypass some of it. The real protection is on the server: one question at a time, server timing, random questions and hidden answer keys.",
      "The system never accuses a student of cheating or lowers a grade automatically: violations and similarity scores are information for the lecturer's decision.",
    ],
  },
  {
    id: "kazus",
    audience: "all",
    title: "Case questions (kazus)",
    points: [
      "\"Case (choice)\" — a case text plus a question with one or more correct options; graded automatically.",
      "\"Case (written)\" — the student writes an analysis; the lecturer grades it manually with a comment, and the total is recalculated.",
      "Case questions use the same per-question timing, reading lens and violation monitoring.",
    ],
  },
  {
    id: "plan",
    audience: "staff",
    title: "Every-3-weeks plan",
    points: [
      "Enter the term dates on Mini-tests → 3-week plan. The term is split into 21-day windows; fewer than 7 days left at the end are added to the last window.",
      "The grid shows each subject–group pair: done, planned (draft), due in the current window, missed, upcoming.",
      "\"Create drafts\" adds a 40-point draft test for every current and future window without one (third week of the window, 09:00). Add questions and publish.",
      "The dashboard and the Mini-tests page warn when the plan falls behind.",
    ],
  },
  {
    id: "bank",
    audience: "staff",
    title: "Importing a question bank",
    points: [
      "Use \"Import JSON\" on a test. The format of the earlier HTML test is accepted: {\"topics\":{\"7\":\"Topic\"},\"questions\":[{\"t\":7,\"y\":\"s\",\"q\":\"Question\",\"o\":[\"A\",\"B\",\"C\",\"D\"],\"a\":[0]}]}.",
      "Types: s — single, m — multiple, tf — true/false, c — case (choice; case text in \"c\"), co — written case.",
      "\"Questions per topic\" gives every student a random selection from the bank.",
      "Never upload files that contain answer keys to public places (a demo site, a shared chat).",
    ],
  },
  {
    id: "integrity",
    audience: "staff",
    title: "Integrity of written work",
    points: [
      "Before uploading, students confirm an honour pledge (\"this is my own work\"); the time is stored.",
      "A text fingerprint of every uploaded file is compared with other submissions of the same assignment; identical files are detected too. See the Integrity page and each submission page.",
      "Similarity is an estimate, not a plagiarism finding. Read both works and decide. Students never see it.",
    ],
  },
  {
    id: "google",
    audience: "all",
    title: "Signing in with Google",
    points: [
      "The sign-in page has a \"Continue with Google\" button. Students use their university Google account.",
      "On first sign-in the account is linked to the student record whose email matches the Google-verified email.",
      "The administrator can restrict allowed domains (e.g. only @university.uz). Accounts outside the list, or without a matching student record, are refused.",
      "In demo mode the Google window is only a simulation: nothing is sent to Google.",
    ],
  },
];

export function guideSections(locale: Locale): GuideSection[] {
  return locale === "uz" ? uz : en;
}
