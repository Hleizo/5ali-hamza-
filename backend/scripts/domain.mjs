// Compile the same domain logic as the browser without importing React or IndexedDB.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = new URL("../src/domain/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const file of ["model", "accounting", "reminders", "query","print","chat","demo"]) {
  const text = readFileSync(
    new URL("../../src/" + file + ".ts", import.meta.url),
    "utf8",
  ).replace(/from "(\.\/\w+)"/g, 'from "$1.js"');
  writeFileSync(new URL(file + ".ts", dir), text);
}
