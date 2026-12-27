import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { installFixture } from "./fixture.mjs";
const db = new PGlite();
try {
  await installFixture((sql) => db.exec(sql));
  const baseline = (
    await db.query(
      readFileSync(
        new URL("../database/verify_catalog.sql", import.meta.url),
        "utf8",
      ),
    )
  ).rows[0];
  const actual = JSON.parse(readFileSync(0, "utf8").trim()).rows[0];
  for (const [key, expected] of Object.entries(baseline)) {
    const values = actual[key];
    const missing = expected.filter((v) => !values.includes(v));
    const extra = values.filter((v) => !expected.includes(v));
    console.log(
      key,
      values.length,
      "expected",
      expected.length,
      "missing",
      missing.length,
      "extra",
      extra.length,
    );
    if (missing.length || extra.length) {
      process.exitCode = 1;
      console.log("First local difference", missing[0]?.slice(0, 145));
      console.log("First hosted difference", extra[0]?.slice(0, 145));
    }
  }
} catch (error) {
  console.error(error.message.slice(0, 120));
  process.exitCode = 1;
} finally {
  await db.close();
}
