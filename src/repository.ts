import { openDB } from "idb";
import { Book, schema, empty, uid } from "./model";
import { check, validate } from "./accounting";
import { demo } from "./demo";
export type Change = {
  action: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
  key?: string;
};
export interface LedgerRepository {
  load(): Promise<Book>;
  save(
    data: Book,
    change: Change,
    blobs?: Map<string, Blob>,
    restore?: boolean,
  ): Promise<Book>;
}
export interface AttachmentRepository {
  file(id: string): Promise<Blob>;
}
export interface BackupRepository {
  backup(b: Book): Promise<Blob>;
  preview(file: File): Promise<{ book: Book; files: Map<string, Blob> }>;
}
export interface Repository
  extends LedgerRepository, AttachmentRepository, BackupRepository {}
async function encode(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let base64 = "";
  for (let i = 0; i < bytes.length; i += 24576)
    base64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 24576)));
  return base64;
}
export function validFile(f: Blob) {
  check(
    f.size > 0 &&
      f.size <= 15 * 1024 * 1024 &&
      ["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(
        f.type,
      ),
    "اختر صورة PNG أو JPEG أو WebP أو PDF حتى 15 ميغابايت",
  );
}
export async function fingerprint(blob: Blob) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
}
export class Local implements Repository {
  constructor(private sandbox: boolean) {}
  private db() {
    return openDB("daftari-" + (this.sandbox ? "demo" : "owner"), 1, {
      upgrade(db) {
        db.createObjectStore("book");
        db.createObjectStore("files");
      },
    });
  }
  async load() {
    const db = await this.db();
    try {
      const data = await db.get("book", 1);
      if (data) return schema.parse(data);
      const b = this.sandbox ? demo() : empty();
      if (this.sandbox) return await this.save(b, { action: "بيانات تجريبية" });
      return b;
    } finally {
      db.close();
    }
  }
  async save(
    data: Book,
    c: Change,
    files = new Map<string, Blob>(),
    restore = false,
  ) {
    const b = schema.parse(data);
    validate(b);
    const key = c.key || uid();
    const db = await this.db();
    try {
      const tx = db.transaction(["book", "files"], "readwrite"),
        store = tx.objectStore("book"),
        current: Book | undefined = await store.get(1);
      if (current?.audit.some((a) => a.key === key)) return current;
      check(
        (current?.rev || 0) === b.rev,
        "تغيّرت البيانات في نافذة أخرى. حدّث الصفحة قبل المتابعة.",
      );
      b.rev++;
      b.audit.push({
        key,
        at: new Date().toISOString(),
        actor: b.profile.owner || "المالك",
        action: c.action,
        reason: c.reason || "",
        before: JSON.stringify(c.before ?? null),
        after: JSON.stringify(c.after ?? null),
      });
      const blobs = tx.objectStore("files");
      try {
        if (restore) await blobs.clear();
        for (const [key, blob] of files) await blobs.put(blob, key);
        await store.put(b, 1);
        await tx.done;
        return b;
      } catch (err) {
        try {
          tx.abort();
        } catch {
          /* Already aborted by IndexedDB. */
        }
        await tx.done.catch(() => {});
        throw err;
      }
    } finally {
      db.close();
    }
  }
  async file(id: string) {
    const db = await this.db();
    try {
      const blob = await db.get("files", id);
      check(blob, "المرفق غير متوفر");
      return blob as Blob;
    } finally {
      db.close();
    }
  }
  async backup(b: Book) {
    const blobs: Record<string, string> = {};
    for (const file of b.files)
      blobs[file.id] = await encode(await this.file(file.id));
    return new Blob([JSON.stringify({ demo: this.sandbox, book: b, blobs })], {
      type: "application/json",
    });
  }
  async preview(f: File) {
    check(f.size < 300 * 1024 * 1024, "ملف كبير جداً");
    const data = JSON.parse(await f.text());
    check(
      data.demo === this.sandbox,
      "لا يمكن خلط البيانات التجريبية والفعلية",
    );
    const book = schema.parse(data.book);
    validate(book);
    const files = new Map<string, Blob>();
    for (const item of book.files) {
      const blob = new Blob(
        [Uint8Array.from(atob(data.blobs[item.id]), (c) => c.charCodeAt(0))],
        { type: item.type },
      );
      validFile(blob);
      check((await fingerprint(blob)) === item.hash, "مرفق تالف");
      files.set(item.id, blob);
    }
    return { book, files };
  }
}
export const repository = (demo: boolean): Repository => new Local(demo);
