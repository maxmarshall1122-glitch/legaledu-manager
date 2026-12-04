import type { Locale } from "@/lib/types";

/**
 * Motivational quotes shown to students: words of famous jurists (with the
 * work or case they come from, so every attribution can be checked), Uzbek
 * and Russian proverbs, and short motivation lines written for this platform
 * (these carry no author and are labelled as the platform's own).
 *
 * `text` is the original wording; `uz` / `en` are translations, given
 * whenever the original is in another language. Uzbek uses ʻ (U+02BB) in
 * oʻ / gʻ and ʼ (U+02BC) for the tutuq belgisi.
 */
export type QuoteLang = "uz" | "ru" | "en" | "la" | "fr";
export type QuoteKind = "jurist" | "proverb" | "motivation";

export interface Quote {
  id: string;
  kind: QuoteKind;
  lang: QuoteLang;
  text: string;
  uz?: string;
  en?: string;
  author?: string;
  role?: { uz: string; en: string };
  /** Work, case or occasion the words come from. */
  source?: string;
  /** Traditionally attributed; the exact source is not certain. */
  attributed?: boolean;
}

const JUSTICE_US = { uz: "AQSh Oliy sudi sudyasi", en: "Justice of the US Supreme Court" };

export const QUOTES: Quote[] = [
  // ---------- jurists ----------
  {
    id: "lessig-code",
    kind: "jurist",
    lang: "en",
    text: "Code is law.",
    uz: "Kod — bu qonun.",
    author: "Lawrence Lessig",
    role: { uz: "Garvard huquq professori, kiberhuquq asoschilaridan", en: "Harvard law professor, a founder of cyber law" },
    source: "Code and Other Laws of Cyberspace, 1999",
  },
  {
    id: "lincoln-resolution",
    kind: "jurist",
    lang: "en",
    text: "Always bear in mind that your own resolution to succeed is more important than any other one thing.",
    uz: "Doimo yodda tut: muvaffaqiyatga erishishga boʻlgan oʻz qatʼiyating hamma narsadan muhimroqdir.",
    author: "Abraham Lincoln",
    role: { uz: "advokat, AQShning 16-prezidenti", en: "lawyer, 16th President of the United States" },
    source: "Letter to Isham Reavis, 5 November 1855",
  },
  {
    id: "lincoln-lawyer",
    kind: "jurist",
    lang: "en",
    text: "If you are resolutely determined to make a lawyer of yourself, the thing is more than half done already.",
    uz: "Agar oʻzingdan yurist yetishtirishga qatʼiy bel bogʻlagan boʻlsang, ishning yarmidan koʻpi allaqachon bajarilgan.",
    author: "Abraham Lincoln",
    role: { uz: "advokat, AQShning 16-prezidenti", en: "lawyer, 16th President of the United States" },
    source: "Letter to Isham Reavis, 5 November 1855",
  },
  {
    id: "holmes-experience",
    kind: "jurist",
    lang: "en",
    text: "The life of the law has not been logic: it has been experience.",
    uz: "Huquqning hayoti mantiq boʻlmagan — u tajriba boʻlgan.",
    author: "Oliver Wendell Holmes Jr.",
    role: JUSTICE_US,
    source: "The Common Law, 1881",
  },
  {
    id: "brandeis-sunlight",
    kind: "jurist",
    lang: "en",
    text: "Sunlight is said to be the best of disinfectants.",
    uz: "Aytishlaricha, quyosh nuri eng yaxshi dezinfeksiya vositasidir. (Oshkoralik haqida.)",
    author: "Louis D. Brandeis",
    role: JUSTICE_US,
    source: "Other People’s Money, 1914",
  },
  {
    id: "hewart-seen",
    kind: "jurist",
    lang: "en",
    text: "Justice should not only be done, but should manifestly and undoubtedly be seen to be done.",
    uz: "Adolat nafaqat qaror topishi, balki ochiq-oydin va shubhasiz koʻrinib turishi ham kerak.",
    author: "Lord Hewart",
    role: { uz: "Angliya Lord Bosh sudyasi", en: "Lord Chief Justice of England" },
    source: "R v Sussex Justices, ex parte McCarthy, 1924",
  },
  {
    id: "ginsburg-fight",
    kind: "jurist",
    lang: "en",
    text: "Fight for the things that you care about, but do it in a way that will lead others to join you.",
    uz: "Oʻzing qadrlagan narsalar uchun kurash, lekin shunday kurashki, boshqalar ham senga qoʻshilsin.",
    author: "Ruth Bader Ginsburg",
    role: JUSTICE_US,
    source: "Radcliffe Day, Harvard, 2015",
  },
  {
    id: "mandela-education",
    kind: "jurist",
    lang: "en",
    text: "Education is the most powerful weapon which you can use to change the world.",
    uz: "Taʼlim — dunyoni oʻzgartirish uchun qoʻllash mumkin boʻlgan eng qudratli quroldir.",
    author: "Nelson Mandela",
    role: { uz: "advokat, Janubiy Afrika prezidenti", en: "lawyer, President of South Africa" },
    source: "Speech in Johannesburg, 2003",
  },
  {
    id: "cardozo-accuser",
    kind: "jurist",
    lang: "en",
    text: "Justice, though due to the accused, is due to the accuser also.",
    uz: "Adolat ayblanuvchining haqi boʻlgani kabi, ayblovchining ham haqidir.",
    author: "Benjamin N. Cardozo",
    role: JUSTICE_US,
    source: "Snyder v. Massachusetts, 1934",
  },
  {
    id: "denning-above",
    kind: "jurist",
    lang: "en",
    text: "Be you never so high, the law is above you.",
    uz: "Qanchalik baland boʻlmagin, qonun sendan balanddir.",
    author: "Lord Denning (Thomas Fuller’s words)",
    role: { uz: "Angliya Apellyatsiya sudi raisi", en: "Master of the Rolls, England" },
    source: "Gouriet v Union of Post Office Workers, 1977",
  },
  {
    id: "bacon-knowledge",
    kind: "jurist",
    lang: "la",
    text: "Ipsa scientia potestas est.",
    en: "Knowledge itself is power.",
    uz: "Bilimning oʻzi — qudrat.",
    author: "Francis Bacon",
    role: { uz: "Angliya Lord-kansleri, faylasuf", en: "Lord Chancellor of England, philosopher" },
    source: "Meditationes Sacrae, 1597",
  },
  {
    id: "cicero-servi",
    kind: "jurist",
    lang: "la",
    text: "Legum servi sumus, ut liberi esse possimus.",
    en: "We are servants of the laws so that we may be free.",
    uz: "Erkin boʻla olishimiz uchun qonunlarga xizmat qilamiz.",
    author: "Marcus Tullius Cicero",
    role: { uz: "Rim advokati va notiqi", en: "Roman advocate and orator" },
    source: "Pro Cluentio, 146",
  },
  {
    id: "ulpian-justice",
    kind: "jurist",
    lang: "la",
    text: "Iustitia est constans et perpetua voluntas ius suum cuique tribuendi.",
    en: "Justice is the constant and perpetual will to render to each their due.",
    uz: "Adolat — har kimga oʻz haqqini berishga boʻlgan doimiy va abadiy irodadir.",
    author: "Ulpian",
    role: { uz: "Rim huquqshunosi", en: "Roman jurist" },
    source: "Digest of Justinian, 1.1.10",
  },
  {
    id: "montesquieu-liberty",
    kind: "jurist",
    lang: "fr",
    text: "La liberté est le droit de faire tout ce que les lois permettent.",
    en: "Liberty is the right to do everything the laws permit.",
    uz: "Erkinlik — qonunlar ruxsat bergan hamma narsani qilish huquqidir.",
    author: "Montesquieu",
    role: { uz: "huquq faylasufi", en: "legal philosopher" },
    source: "De l’esprit des lois, 1748, XI.3",
  },
  {
    id: "temur-justice",
    kind: "jurist",
    lang: "uz",
    text: "Kuch — adolatdadir.",
    en: "Strength lies in justice.",
    author: "Amir Temur",
    role: { uz: "davlat arbobi, sarkarda", en: "statesman and commander" },
    attributed: true,
  },

  // ---------- proverbs ----------
  { id: "uz-bilim", kind: "proverb", lang: "uz", text: "Bilagi zoʻr birni yiqar, bilimi zoʻr — mingni.", en: "The strong of arm can bring down one; the strong of mind, a thousand." },
  { id: "uz-oqigan", kind: "proverb", lang: "uz", text: "Oʻqigan oʻzar, oʻqimagan toʻzar.", en: "Those who study get ahead; those who don’t fall apart." },
  { id: "uz-igna", kind: "proverb", lang: "uz", text: "Ilm olish — igna bilan quduq qazish.", en: "Gaining knowledge is digging a well with a needle." },
  { id: "uz-mehnat", kind: "proverb", lang: "uz", text: "Mehnatning tagi — rohat.", en: "At the bottom of hard work lies reward." },
  { id: "uz-sabr", kind: "proverb", lang: "uz", text: "Sabr tagi — sariq oltin.", en: "At the bottom of patience lies gold." },
  { id: "uz-ilmli", kind: "proverb", lang: "uz", text: "Ilmli ming yashar, ilmsiz bir yashar.", en: "The learned live a thousand years; the unlearned, only one." },
  { id: "ru-trud", kind: "proverb", lang: "ru", text: "Без труда не выловишь и рыбку из пруда.", uz: "Mehnatsiz hovuzdan baliqcha ham tutolmaysan.", en: "Without effort you can’t even pull a little fish out of a pond." },
  { id: "ru-svet", kind: "proverb", lang: "ru", text: "Ученье — свет, а неученье — тьма.", uz: "Oʻqish — nur, oʻqimaslik — zulmat.", en: "Learning is light, and ignorance is darkness." },
  { id: "ru-povtorenie", kind: "proverb", lang: "ru", text: "Повторение — мать учения.", uz: "Takrorlash — bilim onasi.", en: "Repetition is the mother of learning." },
  { id: "ru-terpenie", kind: "proverb", lang: "ru", text: "Терпение и труд всё перетрут.", uz: "Sabr va mehnat hamma narsani yengadi.", en: "Patience and work grind through everything." },
  { id: "ru-vek", kind: "proverb", lang: "ru", text: "Век живи — век учись.", uz: "Bir umr yasha — bir umr oʻrgan.", en: "Live a lifetime, learn a lifetime." },
  { id: "ru-doroga", kind: "proverb", lang: "ru", text: "Дорогу осилит идущий.", uz: "Yoʻlni yurgan bosib oʻtadi.", en: "The road is conquered by the one who walks it." },

  // ---------- motivation lines written for the platform ----------
  {
    id: "m-competition",
    kind: "motivation",
    lang: "uz",
    text: "Harakat qilmasang, sen tayyor boʻlgan paytga kelib raqobat allaqachon kuchli boʻladi. Bugundan boshla.",
    en: "If you don’t make the effort, by the time you are ready the competition will already be strong. Start today.",
  },
  {
    id: "m-study-well",
    kind: "motivation",
    lang: "uz",
    text: "Yaxshilab oʻqimasang, katta odam boʻlish qiyin. Yaxshilab oʻqisang — oilang ham, ustozlaring ham sen bilan faxrlanadi.",
    en: "Without studying well, it is hard to become someone. Study well, and your family and teachers will be proud of you.",
  },
  {
    id: "m-foundation",
    kind: "motivation",
    lang: "uz",
    text: "Bugungi mashaqqat — ertangi kasbingning poydevori.",
    en: "Today’s hard work is the foundation of tomorrow’s career.",
  },
  {
    id: "m-step",
    kind: "motivation",
    lang: "uz",
    text: "Kiberhuquq bir kunda oʻrganilmaydi, lekin kuniga bir qadam bir yilda katta yoʻlga aylanadi.",
    en: "Cyber law isn’t learned in a day, but a step a day becomes a long road in a year.",
  },
  {
    id: "m-ru-wait",
    kind: "motivation",
    lang: "ru",
    text: "Конкуренция не ждёт: пока ты откладываешь, кто-то уже готовится.",
    uz: "Raqobat kutib turmaydi: sen keyinga surayotganingda, kimdir allaqachon tayyorlanyapti.",
    en: "Competition doesn’t wait: while you put things off, someone is already preparing.",
  },
  {
    id: "m-ru-defend",
    kind: "motivation",
    lang: "ru",
    text: "Сегодня ты учишься — завтра ты защищаешь. Каждая выученная статья — твой аргумент.",
    uz: "Bugun oʻqiysan — ertaga himoya qilasan. Oʻrganilgan har bir modda — sening dalilingdir.",
    en: "Today you study, tomorrow you defend. Every article you learn is your argument.",
  },
  {
    id: "m-ru-hard",
    kind: "motivation",
    lang: "ru",
    text: "Не бойся трудных дел: сильными юристами становятся именно на них.",
    uz: "Qiyin ishlardan qoʻrqma: kuchli yuristlar aynan ularda yetishadi.",
    en: "Don’t fear hard cases: that is exactly where strong lawyers are made.",
  },
  {
    id: "m-en-opponent",
    kind: "motivation",
    lang: "en",
    text: "Somewhere, your future opponent is reading the case you skipped. Read it too.",
    uz: "Qayerdadir boʻlajak raqibing sen oʻtkazib yuborgan ishni oʻqiyapti. Sen ham oʻqi.",
  },
  {
    id: "m-en-discipline",
    kind: "motivation",
    lang: "en",
    text: "Discipline beats motivation: show up, open the book, finish one task.",
    uz: "Intizom ilhomdan kuchli: kel, kitobni och, bitta vazifani oxiriga yetkaz.",
  },
  {
    id: "m-en-steps",
    kind: "motivation",
    lang: "en",
    text: "Small steps every day beat one big sprint the night before the exam.",
    uz: "Har kungi kichik qadamlar imtihon oldidan bir kechalik yugurishdan afzal.",
  },
];

export function quoteAt(i: number): Quote {
  const n = QUOTES.length;
  return QUOTES[((i % n) + n) % n];
}

/** Translation into the interface language, or null when the original already is in it. */
export function quoteTranslation(q: Quote, locale: Locale): string | null {
  if (q.lang === locale) return null;
  return (locale === "uz" ? q.uz : q.en) ?? null;
}

/** A random starting point, so each visit opens on a different quote. Server-side only. */
export function randomQuoteIndex(): number {
  return Math.floor(Math.random() * QUOTES.length);
}

/** Order for the bottom ticker: interleaves kinds so jurists, proverbs and lines alternate. */
export function tickerOrder(start: number): Quote[] {
  const byKind = (k: QuoteKind) => QUOTES.filter((q) => q.kind === k);
  const lists = [byKind("jurist"), byKind("motivation"), byKind("proverb")];
  const out: Quote[] = [];
  for (let i = 0; out.length < QUOTES.length; i++) {
    for (const list of lists) if (i < list.length) out.push(list[(i + start) % list.length]);
  }
  return out;
}
