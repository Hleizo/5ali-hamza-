export async function recognize(blob: Blob, progress: (msg: string) => void) {
  let worker: import("tesseract.js").Worker | undefined;
  const path = location.origin + "/vendor";
  async function scan(file: Blob | HTMLCanvasElement) {
    const { createWorker, OEM } = await import("tesseract.js");
    worker ??= await createWorker(["ara", "eng"], OEM.LSTM_ONLY, {
      workerPath: path + "/worker.min.js",
      workerBlobURL: false,
      corePath: path,
      langPath: path,
      cacheMethod: "none",
      logger: (m) => {
        if (m.status === "recognizing text")
          progress("Ù‚Ø±Ø§Ø¡Ø© Ø§Ù„Ù†Øµ " + Math.round(m.progress * 100) + "%");
      },
    });
    const text = (await worker.recognize(file)).data.text.replace(
      /[\u200e\u200f]/g,
      "",
    );
    // A mixed Arabic/English model can interpret Latin codes as Arabic digits.
    // Recheck only the invoice line, retaining the original company and totals.
    const reference =
      /^\s*(?:invoice|ref)\s*(?:no\.?)?\s*[:#-]?\s*([a-z0-9][a-z0-9\/-]*)/im;
    const first = reference.exec(text);
    if (!first || !/[\u0600-\u06ff]/.test(text) || /[a-z]/i.test(first[1]))
      return text;
    try {
      await worker.reinitialize("eng", OEM.LSTM_ONLY);
      const english = (await worker.recognize(file)).data.text;
      const second = reference.exec(english);
      if (
        second &&
        second[1].length > first[1].length &&
        /\d/.test(second[1])
      ) {
        return text.replace(first[0], () => second[0].trimStart());
      }
      return text;
    } catch {
      return text;
    } finally {
      await worker.terminate();
      worker = undefined;
    }
  }
  try {
    if (blob.type !== "application/pdf") return await scan(blob);
    const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdf.GlobalWorkerOptions.workerSrc = path + "/pdf.worker.min.mjs";
    const loading = pdf.getDocument({
      data: await blob.arrayBuffer(),
      wasmUrl: path + "/wasm/",
      standardFontDataUrl: path + "/standard_fonts/",
      disableAutoFetch: true,
      disableStream: true,
    });
    const doc = await loading.promise;
    const pages = [];
    try {
      for (let i = 1; i <= doc.numPages; i++) {
        progress("Ù‚Ø±Ø§Ø¡Ø© ØµÙØ­Ø© " + i + " / " + doc.numPages);
        const page = await doc.getPage(i);
        const s = (await page.getTextContent()).items
          .map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : " ") : ""))
          .join("")
          .trim();
        if (s.length > 12) pages.push(s);
        else {
          const canvas = document.createElement("canvas"),
            size = page.getViewport({ scale: 1 }),
            viewport = page.getViewport({
              scale: Math.min(2.5, 2300 / Math.max(size.width, size.height)),
            });
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvas, viewport }).promise;
          pages.push(await scan(canvas));
          canvas.width = 0;
        }
        page.cleanup();
      }
    } finally {
      await loading.destroy();
    }
    return pages.join("\n");
  } finally {
    await worker?.terminate();
  }
}
