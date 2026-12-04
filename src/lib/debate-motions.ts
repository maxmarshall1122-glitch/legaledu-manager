/**
 * Ready-made debate motions for cyber law and digital law classes, so a topic
 * can be posted in seconds during a lesson. Each has an Uzbek and an English
 * wording; the lecturer can edit the text before opening the debate.
 */
export interface StarterMotion {
  id: string;
  uz: string;
  en: string;
}

export const STARTER_MOTIONS: StarterMotion[] = [
  { id: "localisation", uz: "Fuqarolarning shaxsga doir maʼlumotlari faqat mamlakat ichidagi serverlarda saqlanishi shart", en: "Citizens’ personal data must be stored only on servers inside the country" },
  { id: "anonymity", uz: "Ijtimoiy tarmoqlarda anonim akkauntlar taqiqlanishi kerak", en: "Anonymous accounts on social networks should be banned" },
  { id: "encryption", uz: "Davlat organlari sud qarori bilan shifrlangan xabarlarni oʻqish imkoniyatiga ega boʻlishi kerak", en: "State bodies should be able to read encrypted messages with a court order" },
  { id: "ai-judge", uz: "Kichik fuqarolik nizolarini sunʼiy intellekt hal qilishiga ruxsat berilsin", en: "Artificial intelligence should be allowed to decide small civil disputes" },
  { id: "ai-author", uz: "Sunʼiy intellekt yaratgan asar mualliflik huquqi bilan himoyalanishi kerak", en: "Works created by artificial intelligence should be protected by copyright" },
  { id: "hackback", uz: "Kiberhujumga uchragan kompaniyaga javob hujumi (hack back) qilish huquqi berilsin", en: "Companies hit by a cyberattack should have the right to hack back" },
  { id: "ransom", uz: "Toʻlov talab qiluvchi dasturlar (ransomware) egalariga toʻlov qilish qonun bilan taqiqlansin", en: "Paying ransomware operators should be prohibited by law" },
  { id: "forgotten", uz: "Har bir inson internetdan oʻzi haqidagi maʼlumotni oʻchirtirish (unutilish) huquqiga ega boʻlishi kerak", en: "Everyone should have the right to have information about them erased from the internet (the right to be forgotten)" },
  { id: "platform-liability", uz: "Platformalar foydalanuvchilar joylagan noqonuniy kontent uchun javobgar boʻlishi kerak", en: "Platforms should be liable for illegal content posted by their users" },
  { id: "facial", uz: "Jamoat joylarida yuzni tanish tizimlaridan foydalanish taqiqlanishi kerak", en: "Facial recognition in public places should be banned" },
  { id: "e-signature", uz: "Elektron raqamli imzo barcha shartnomalarda qoʻlda qoʻyilgan imzo bilan teng kuchga ega boʻlishi kerak", en: "An electronic digital signature should carry the same weight as a handwritten one in every contract" },
  { id: "crypto", uz: "Kriptovalyutalar bilan hisob-kitob qilish qonuniylashtirilishi kerak", en: "Payments in cryptocurrency should be legalised" },
  { id: "bug-bounty", uz: "Zaiflikni topib, xabar bergan «oq» xakerlar jinoiy javobgarlikdan ozod etilsin", en: "Ethical hackers who find and report a vulnerability should be exempt from criminal liability" },
  { id: "kids-social", uz: "16 yoshgacha boʻlgan bolalarga ijtimoiy tarmoqlardan foydalanish taqiqlanishi kerak", en: "Children under 16 should be banned from social networks" },
  { id: "shutdown", uz: "Favqulodda holatlarda internetni oʻchirib qoʻyish hech qachon oqlanmaydi", en: "Shutting down the internet is never justified, even in an emergency" },
  { id: "digital-evidence", uz: "Ijtimoiy tarmoqdagi skrinshot sudda yetarli dalil boʻla oladi", en: "A screenshot from a social network is sufficient evidence in court" },
];
