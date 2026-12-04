import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "demo-2026";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel(/Elektron pochta|Email/).fill(email);
  await page.getByLabel(/Parol|Password/).fill(PASSWORD);
  await page.getByRole("button", { name: /^(Kirish|Sign in)$/ }).click();
  await page.waitForURL(/\/(dashboard|my)$/);
}

/** The lecturer's language choice persists between tests; the newer tests are written in Uzbek. */
async function useUzbek(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Oʻzbekcha" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uz");
}

async function logout(page: Page) {
  await page.context().clearCookies({ name: "le_demo_session" });
}

test.describe.configure({ mode: "serial" });

test("rejects wrong password and redirects anonymous users to login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Elektron pochta").fill("lecturer@demo.codecourt.local");
  await page.getByLabel("Parol").fill("wrong");
  await page.getByRole("button", { name: "Kirish", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "notoʻgʻri" })).toBeVisible();
});

test("lecturer: Uzbek by default, every navigation item works, language persists", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await expect(page.getByRole("heading", { level: 1, name: "Boshqaruv paneli" })).toBeVisible();
  await expect(page.getByText("Demo rejim")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Asosiy navigatsiya" }).first();
  const items = ["Talabalar", "Guruhlar", "Fanlar", "Topshiriqlar", "Topshirilgan ishlar", "Baholash va fikr-mulohaza", "Mini-testlar", "Debatlar", "AI yordamchi", "Halollik", "Oʻquv materiallari", "Hisobotlar", "Qoʻllanma", "Sozlamalar", "Boshqaruv paneli"];
  for (const name of items) {
    const link = nav.getByRole("link", { name });
    const href = await link.getAttribute("href");
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByText("Xatolik yuz berdi")).toHaveCount(0);
  }
  await page.getByRole("banner").getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("lecturer: add a student, duplicate ID is rejected, search finds them", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/students");
  await page.getByRole("button", { name: "Add student" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Student ID").fill("E2E-26-0001");
  await dialog.getByLabel("Full name").fill("Playwright Fictional");
  await dialog.getByLabel("LAW-101").check();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Student created.")).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E-26-0001" })).toBeVisible();

  await page.getByRole("button", { name: "Add student" }).click();
  await dialog.getByLabel("Student ID").fill("e2e-26-0001");
  await dialog.getByLabel("Full name").fill("Duplicate");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("A student with this ID already exists.")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("searchbox", { name: "Search" }).first().fill("Playwright");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /E2E-26-0001/ })).toBeVisible();
});

test("lecturer: create and publish an assignment for LAW-101", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/assignments/new");
  await page.getByLabel("Title").fill("E2E fictional essay");
  await page.getByLabel("Assignment language").selectOption("en");
  await page.getByLabel("Deadline").fill("2030-01-15T18:00");
  await page.getByRole("checkbox", { name: "LAW-101" }).check();
  await page.getByLabel("Start from template").selectOption("essay");
  await expect(page.getByLabel("Instructions", { exact: true })).toHaveValue(/2,000–2,500 words/);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "E2E fictional essay" })).toBeVisible();
  await expect(page.getByText("Published", { exact: true })).toBeVisible();
});

test("student: sees the assignment, uploads a file; cannot open staff pages", async ({ page }) => {
  await login(page, "student1@demo.codecourt.local");
  await expect(page).toHaveURL(/\/my$/);
  await page.getByRole("link", { name: "E2E fictional essay" }).click();
  const pledge = page.getByRole("checkbox", { name: /mustaqil|independently/ });
  await page.getByLabel(/Files|Fayllar/).setInputFiles({ name: "my-essay.txt", mimeType: "text/plain", buffer: Buffer.from("Fictional essay text for E2E.") });
  // the integrity pledge is required before uploading
  await page.getByRole("button", { name: /^(Upload|Yuklash)$/ }).click();
  await expect(page.getByText(/halollik majburiyatini tasdiqlang|confirm the honour pledge/i).first()).toBeVisible();
  await pledge.check();
  await page.getByRole("button", { name: /^(Upload|Yuklash)$/ }).click();
  await expect(page.getByText(/Submission uploaded\.|Ish yuklandi\./)).toBeVisible();
  await expect(page.getByText("my-essay.txt")).toBeVisible();
  // spoofed file is rejected server-side
  await page.getByLabel(/Files|Fayllar/).setInputFiles({ name: "evil.pdf", mimeType: "application/pdf", buffer: Buffer.from("MZ not a pdf") });
  await pledge.check();
  await page.getByRole("button", { name: /^(Upload|Yuklash)$/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "evil.pdf" })).toBeVisible();

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/my$/);
  const res = await page.request.get("/api/reports?type=grades");
  expect(res.status()).toBe(403);
});

test("lecturer: grades the submission with rubric, approves; student sees the final score", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/grading");
  await page.getByRole("row", { name: /E2E fictional essay/ }).getByRole("link", { name: "Grade" }).click();
  await expect(page.getByText("Live AI review is disabled")).toBeVisible();
  const scores = [22, 18, 17, 13, 9, 8];
  for (const [i, s] of scores.entries()) await page.locator(`#score-${i}`).fill(String(s));
  await expect(page.getByText("87 / 100")).toBeVisible();
  await page.locator("#score-0").fill("30");
  await expect(page.getByText("Score must be between 0 and 25.")).toBeVisible();
  await page.locator("#score-0").fill("22");
  await page.getByLabel("Feedback for the student").fill("Solid fictional work.");
  await page.getByRole("button", { name: "Approve final grade" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Approve final grade" }).click();
  await expect(page.getByText("Final grade approved.")).toBeVisible();
  await expect(page.getByText("Instructor-approved evaluation")).toBeVisible();

  await logout(page);
  await login(page, "student1@demo.codecourt.local");
  await page.getByRole("link", { name: "E2E fictional essay" }).click();
  await expect(page.getByText("Solid fictional work.")).toBeVisible();
  await expect(page.getByText(/87/).first()).toBeVisible();
});

test("reports export CSV and dark theme / mobile navigation work", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/reports?type=grades");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Export CSV" }).click()]);
  expect(download.suggestedFilename()).toMatch(/codecourt-grades-.*\.csv/);

  await page.getByRole("button", { name: "Toggle dark theme" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Students" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Students" })).toBeVisible();
});

test("settings: the backend check says plainly that demo mode has no real backend", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/settings");
  await page.getByRole("button", { name: /^(Check the backend|Backendni tekshirish)$/ }).click();
  await expect(page.getByText(/^(Demo mode: no real backend is connected|Demo rejim: haqiqiy backend ulanmagan)/)).toBeVisible();
  await expect(page.getByText(/^(The backend is ready|Backend tayyor)\.$/)).toHaveCount(0);
});

test("student: mini-test — rules, one question at a time, a violation cancels the attempt, restart, result", async ({ page }) => {
  await login(page, "student1@demo.codecourt.local");
  await expect(page.getByText(/Hozir 1 ta mini-test ochiq/)).toBeVisible();
  await page.getByRole("navigation", { name: "Asosiy navigatsiya" }).first().getByRole("link", { name: "Mening testlarim" }).click();
  await page.getByRole("link", { name: /Kiberhuquq: 1-mini-test/ }).click();
  await expect(page.getByRole("heading", { name: "Qoidalar" })).toBeVisible();
  const start = page.getByRole("button", { name: "Testni boshlash" });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox", { name: /mustaqil/ }).check();
  await start.click();
  await expect(page.getByText("6 tadan 1-savol")).toBeVisible();
  // The question text is drawn on a canvas ("reading lens"): it is not in the page text.
  await expect(page.locator("canvas").first()).toBeVisible();
  // Trying to open developer tools is a violation: the attempt is cancelled.
  await page.keyboard.press("F12");
  await expect(page.getByRole("heading", { name: "Qoidabuzarlik qayd etildi" })).toBeVisible();
  await expect(page.getByText(/Qoidabuzarliklar: 1\/3/)).toBeVisible();
  await page.getByRole("button", { name: "Test sahifasiga qaytish" }).click();
  await page.getByRole("checkbox", { name: /mustaqil/ }).check();
  await page.getByRole("button", { name: /Qaytadan boshlash/ }).click();
  for (let i = 1; i <= 6; i++) {
    await expect(page.getByText(`6 tadan ${i}-savol`)).toBeVisible();
    const answer = page.getByLabel("Javobingiz");
    if (await answer.isVisible()) await answer.fill("Fictional written analysis for the end-to-end test.");
    else await page.getByRole("button", { name: "A", exact: true }).click();
    await page.getByRole("button", { name: /^(Keyingi|Yuborish va yakunlash)$/ }).click();
  }
  await expect(page.getByText("Test yakunlandi")).toBeVisible();
  await expect(page.getByText("Javoblaringiz saqlandi.")).toBeVisible();
  await page.goto("/my/tests");
  await expect(page.getByText("Yakunlangan").first()).toBeVisible();
});

test("lecturer: sees the attempt and the violation log; unlocks a locked student", async ({ page }) => {
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/tests");
  await page.getByRole("link", { name: /Kiberhuquq: 1-mini-test/ }).click();
  await page.getByRole("link", { name: /^(Results|Natijalar)$/ }).click();
  await expect(page.getByRole("row", { name: /DEMO-24-0001/ })).toContainText(/Completed|Yakunlagan/);
  await page.getByRole("link", { name: /^(Violations|Qoidabuzarliklar)$/ }).click();
  await expect(page.getByText(/Tried to open developer tools|Dasturchi vositalarini ochishga urindi/).first()).toBeVisible();

  await page.goto("/tests");
  await page.getByRole("link", { name: /Moliya huquqi: 1-mini-test/ }).click();
  await page.getByRole("link", { name: /^(Results|Natijalar)$/ }).click();
  const row = page.getByRole("row", { name: /DEMO-23-0012/ });
  await expect(row).toContainText(/Locked|Bloklangan/);
  await row.getByRole("button", { name: /Unlock|Blokdan chiqarish/ }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Confirm|Tasdiqlash/ }).click();
  await expect(page.getByText(/Student unlocked\.|Talaba blokdan chiqarildi\./)).toBeVisible();
  await expect(row).toContainText(/Not started|Boshlamagan/);
});

test("demo Google sign-in: unknown emails are refused; first sign-in links a fictional student record", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Google orqali kirish" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Demo simulyatsiya")).toBeVisible();
  await dialog.getByLabel("Boshqa pochta").fill("someone@example.org");
  await dialog.getByRole("button", { name: "Davom etish" }).click();
  await expect(dialog.getByText(/hech bir talaba yozuviga biriktirilmagan/)).toBeVisible();
  await dialog.getByRole("button", { name: /Bekzod Aliyev/ }).click();
  await page.waitForURL(/\/my$/);
  await expect(page.getByText("Bekzod Aliyev").first()).toBeVisible();
  await page.goto("/my/tests");
  await expect(page.getByRole("link", { name: /Kiberhuquq: 1-mini-test/ })).toBeVisible();
});

test("command palette: Ctrl+K opens it, arrows and Enter jump to a section, search falls back", async ({ page }) => {
  await logout(page);
  await login(page, "lecturer@demo.codecourt.local");
  const box = page.getByRole("combobox", { name: /Boʻlim, amal yoki qidiruv|Section, action or search/ });
  // the shortcut is handled once the page has hydrated: retry the key press until the palette is up
  await expect(async () => {
    if (!(await box.isVisible())) await page.keyboard.press("Control+k");
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(box).toBeFocused();
  // the lecturer chose English in an earlier test; the palette follows the interface language
  await box.fill("stud");
  await expect(page.getByRole("option", { selected: true })).toContainText(/Students|Talabalar/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: /^(Students|Talabalar)$/ })).toBeVisible();
  await expect(box).toHaveCount(0);
  await page.keyboard.press("Control+k");
  await box.fill("Aziza");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=Aziza$/);
});

test("student: motivational quotes are shown and a presentation link (Canva) can be handed in without a file", async ({ page }) => {
  await login(page, "student2@demo.codecourt.local");
  // quote strip under the header, the quote card and the bottom ticker
  await expect(page.getByText("Bugungi iqtibos").or(page.getByText("Quote for this visit")).first()).toBeVisible();
  await expect(page.locator(".quote-ticker")).toBeVisible();
  await page.getByRole("link", { name: /Administrative procedure reform/ }).click();
  const url = page.locator('input[name="link_url"]').first();
  await url.fill("javascript:alert(1)");
  await page.getByRole("checkbox", { name: /mustaqil|independently/ }).check();
  await page.getByRole("button", { name: /^(Upload|Yuklash)$/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /https/ })).toBeVisible();
  await url.fill("https://www.canva.com/design/E2E-FICTIONAL/view");
  await page.locator('input[name="link_title"]').first().fill("Mening taqdimotim");
  await page.getByRole("button", { name: /^(Upload|Yuklash)$/ }).click();
  await expect(page.getByText(/Submission uploaded\.|Ish yuklandi\./)).toBeVisible();
  const link = page.getByRole("link", { name: /Mening taqdimotim/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toHaveAttribute("target", "_blank");
});

test("debates: the lecturer posts a motion in class, a student takes a side and argues, then everyone votes", async ({ page, browser, baseURL }) => {
  // Two people at once, each signed in once, in separate browsers.
  await login(page, "lecturer@demo.codecourt.local");
  const studentContext = await browser.newContext({ baseURL, locale: "uz-UZ" });
  const student = await studentContext.newPage();
  await login(student, "student1@demo.codecourt.local");

  await page.goto("/debates");
  await useUzbek(page);
  await page.getByRole("button", { name: "Yangi debat" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Debat mavzusi/).fill("E2E: shifrlangan xabarlarga davlat kirishi taqiqlansin");
  await dialog.getByRole("checkbox", { name: /LAW-101/ }).check();
  await dialog.getByRole("button", { name: "Debat yaratish" }).click();
  await page.waitForURL(/\/debates\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Ochiq", { exact: true }).first()).toBeVisible();

  await student.goto("/my/debates");
  await student.getByRole("link", { name: /E2E: shifrlangan/ }).click();
  await student.getByRole("button", { name: "Tarafdor", exact: true }).click();
  await expect(student.getByText(/Sizning tomoningiz: Tarafdor/)).toBeVisible();
  await student.getByLabel(/tomoni uchun dalilingiz/).fill("Shifrlash — har bir fuqaroning xavfsizligi; zaif nuqta hammaga xavf soladi.");
  await student.getByRole("button", { name: "Yuborish" }).click();
  await expect(student.getByText("Shifrlash — har bir fuqaroning xavfsizligi", { exact: false })).toBeVisible();

  // the lecturer's board refreshes by itself and shows the argument with the author's name
  await expect(page.getByText("Shifrlash — har bir fuqaroning xavfsizligi", { exact: false })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Ovoz berishni boshlash" }).click();
  await expect(page.getByText("Ovoz berish", { exact: true }).first()).toBeVisible();
  const boardUrl = page.url();
  await page.goto(boardUrl + "/live");
  await expect(page.getByRole("timer")).toBeVisible();

  await student.reload();
  await student.getByRole("button", { name: "Qarshi", exact: true }).click();
  await expect(student.getByRole("button", { name: "Qarshi", exact: true })).toHaveAttribute("aria-pressed", "true");
  await studentContext.close();
});

test("AI assistant: without a server key it says so honestly and gives no fake answers", async ({ page }) => {
  await login(page, "student1@demo.codecourt.local");
  await page.goto("/assistant");
  await expect(page.getByText("AI yordamchi hali yoqilmagan")).toBeVisible();
  await expect(page.getByLabel("Savolingizni yozing…")).toBeDisabled();
  await expect(page.getByText(/CodeCourt bu suhbatni saqlamaydi/)).toBeVisible();
  await logout(page);
  await login(page, "lecturer@demo.codecourt.local");
  await page.goto("/assistant");
  await useUzbek(page);
  await expect(page.getByText(/ANTHROPIC_API_KEY/)).toBeVisible();
  // the debates page offers motion ideas through the assistant
  await page.goto("/debates");
  await page.getByRole("link", { name: "AI dan mavzu gʻoyalari" }).click();
  await expect(page.getByLabel("Savolingizni yozing…")).toHaveValue(/munozara mavzusini taklif qil/);
});
