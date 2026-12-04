import fs from "node:fs";
import path from "node:path";

/**
 * Builds supabase/setup.sql: every migration in filename order, wrapped in one
 * transaction, so a fresh Supabase project can be set up by pasting a single
 * file into the SQL editor. `npm run db:bundle` writes it; a test checks that
 * the committed file is up to date and the PostgreSQL tests run it.
 */
export const MIGRATIONS_DIR = path.resolve("supabase/migrations");
export const SETUP_SQL_PATH = path.resolve("supabase/setup.sql");

export function migrationFiles(dir = MIGRATIONS_DIR): string[] {
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d+_[\w-]+\.sql$/.test(f))
    .sort();
}

const HEADER = (files: string[]) => `-- =============================================================================
-- LegalEdu Manager — database setup in ONE file (backend)
--
-- Oʻzbekcha:
--   1. Supabase → loyihangiz → SQL Editor → New query.
--   2. Shu faylning BUTUN matnini joylang va Run ni bosing.
--   3. Faqat YANGI, boʻsh loyiha uchun. Hammasi bitta tranzaksiyada bajariladi:
--      biror xato boʻlsa, hech narsa oʻzgarmaydi.
--   4. Keyin docs/BACKEND.md dagi qolgan qadamlarni bajaring
--      (kalitlar, birinchi oʻqituvchi, tekshiruv).
--
-- English:
--   Paste the whole file into Supabase → SQL Editor and press Run. For a new,
--   empty project only. Everything runs in one transaction: on any error
--   nothing is changed. Then follow docs/BACKEND.md.
--
-- Generated from supabase/migrations by \`npm run db:bundle\`. Do not edit by hand.
-- Contents (${files.length} migrations):
${files.map((f, i) => `--   ${i + 1}. ${f}`).join("\n")}
-- =============================================================================
`;

const FOOTER = `
-- =============================================================================
-- Next step (not run automatically): make your own account the lecturer.
-- 1) Authentication → Users → Add user (your email + a strong password).
-- 2) Then run, with your email:
--      update public.profiles set role = 'lecturer' where email = 'sizning.pochtangiz@universitet.uz';
-- =============================================================================
`;

export function buildSetupSql(dir = MIGRATIONS_DIR): string {
  const files = migrationFiles(dir);
  const parts = files.map((f, i) => `-- ----- ${i + 1}/${files.length}: ${f} -----\n\n${fs.readFileSync(path.join(dir, f), "utf8").trim()}\n`);
  return `${HEADER(files)}\nbegin;\n\n${parts.join("\n")}\ncommit;\n${FOOTER}`;
}
