import { useState } from "react";
import { Camera, UploadCloud } from "lucide-react";
import { uid, by } from "./model";
import { useApp, Link, useBlob } from "./ui";
import { fingerprint, validFile } from "./repository";
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function Upload({
  label = "إرفاق إيصال أو صورة",
  image = false,
  camera = false,
  on,
}: {
  label?: string;
  image?: boolean;
  camera?: boolean;
  on: (id: string) => void;
}) {
  const { save, b, w } = useApp(),
    [error, set] = useState("");
  async function handle(f: File) {
    try {
      validFile(f);
      const hash = await fingerprint(f),
        existing = b.files.find((x) => x.hash === hash);
      if (existing) {
        set("الملف مكرر");
        if (confirm("الملف مكرر. استخدام النسخة المحفوظة؟")) on(existing.id);
        return;
      }
      const id = uid();
      if (
        await save(
          (copy) =>
            copy.files.push({
              id,
              w,
              name: f.name,
              hash,
              type: f.type,
              text: "",
            }),
          { action: "إضافة مرفق" },
          new Map([[id, f]]),
        )
      )
        on(id);
    } catch {
      set("اختر صورة أو ملف PDF حتى 15 ميغابايت");
    }
  }
  return (
    <label className="field file-pick">
      {camera ? <Camera /> : <UploadCloud />}
      {label}
      <input
        type="file"
        accept={
          "image/png,image/jpeg,image/webp" +
          (image || camera ? "" : ",application/pdf")
        }
        capture={camera ? "environment" : undefined}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handle(file);
          e.target.value = "";
        }}
      />
      {error && (
        <small role="alert" className="red">
          {error}
        </small>
      )}
    </label>
  );
}
export function Attachment({ id }: { id: string }) {
  const { b, repo } = useApp(),
    url = useBlob(id),
    f = by(b.files, id);
  if (!f) return null;
  return (
    <>
      <Link on={async () => download(await repo.file(id), f.name)}>
        تنزيل {f.name}
      </Link>
      {url &&
        (f.type === "application/pdf" ? (
          <object type="application/pdf" data={url} className="w-full h-80">
            معاينة PDF متاحة عبر التنزيل
          </object>
        ) : (
          <img src={url} alt={f.name} className="max-h-96 object-contain" />
        ))}
    </>
  );
}
