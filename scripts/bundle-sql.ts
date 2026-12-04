import fs from "node:fs";
import { buildSetupSql, migrationFiles, SETUP_SQL_PATH } from "./sql-bundle";

/** Writes supabase/setup.sql from supabase/migrations (run after adding a migration). */
fs.writeFileSync(SETUP_SQL_PATH, buildSetupSql());
console.log(`supabase/setup.sql written (${migrationFiles().length} migrations).`);
