import "dotenv/config";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.resolve(here, "../database/viva.sqlite");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
const schema = fs.readFileSync(path.resolve(here, "../database/schema.sql"), "utf8");
db.exec(schema);
// Migração segura para instalações existentes (SQLite não altera dados já cadastrados).
const userColumns = new Set(db.prepare("PRAGMA table_info(users)").all().map(c => c.name));
for (const [name, definition] of [
  ["phone", "TEXT"], ["birth_date", "TEXT"], ["city", "TEXT"],
  ["accessibility_libras", "INTEGER NOT NULL DEFAULT 0"], ["profile_completed", "INTEGER NOT NULL DEFAULT 0"]
]) {
  if (!userColumns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
}

const count = db.prepare("SELECT COUNT(*) AS n FROM hemocenters").get().n;
if (!count) {
  const insert = db.prepare(`INSERT INTO hemocenters
    (name, region, address, city, state, phone, opening_hours) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const seed = db.transaction(() => {
    insert.run("Hemocentro Central (demo)", "Centro", "Endereço demonstrativo — confirme antes de visitar", "São Paulo", "SP", null, "Consulte a instituição");
    insert.run("Unidade Zona Leste (demo)", "Zona Leste", "Endereço demonstrativo — confirme antes de visitar", "São Paulo", "SP", null, "Consulte a instituição");
    insert.run("Unidade Zona Sul (demo)", "Zona Sul", "Endereço demonstrativo — confirme antes de visitar", "São Paulo", "SP", null, "Consulte a instituição");
  });
  seed();
}
