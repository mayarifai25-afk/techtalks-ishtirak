// Put this file at: lib/meterOcr.ts  (imported as "@/lib/meterOcr")
// Runs in the browser. Shrinks the photo, then asks the server (Gemini) to read the number.

export type OcrResult = {
  value: number | null;
  raw: string;
  confidence: number;
  decimalInferred: boolean;
};

const MAX_SIDE = 1600;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load the image."));
    };
    img.src = url;
  });
}

// Resize to max 1600px and re-encode as JPEG so the upload is small and fast
async function shrinkImage(file: File): Promise<Blob> {
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image.");
  ctx.drawImage(img, 0, 0, w, h);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not process the image.")),
      "image/jpeg",
      0.9
    );
  });
}

// If the decimal point was missed, use the previous reading's format as a hint.
// Example: previous = 5842.6 (4 int digits + 1 decimal), OCR gave "58426" -> 5842.6
function applyDecimalHint(
  token: string,
  previousReading?: number | null
): { value: number; inferred: boolean } {
  const plain = Number(token);
  if (token.includes(".") || previousReading == null || previousReading === 0) {
    return { value: plain, inferred: false };
  }

  const [prevInt, prevDec] = String(previousReading).split(".");
  if (!prevDec) return { value: plain, inferred: false };

  const expectedDigits = prevInt.length + prevDec.length;
  if (token.length === expectedDigits) {
    const cut = token.length - prevDec.length;
    return {
      value: Number(`${token.slice(0, cut)}.${token.slice(cut)}`),
      inferred: true,
    };
  }
  return { value: plain, inferred: false };
}

const CONFIDENCE_MAP: Record<string, number> = {
  high: 90,
  medium: 60,
  low: 30,
};

export async function readMeterNumber(
  file: File,
  previousReading?: number | null
): Promise<OcrResult> {
  const blob = await shrinkImage(file);

  const form = new FormData();
  form.append("photo", new File([blob], "meter.jpg", { type: "image/jpeg" }));

  const res = await fetch("/api/worker/meter-readings/ocr", {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    let message = "Could not read the photo.";
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const data = (await res.json()) as { reading?: string; confidence?: string };
  const rawText = String(data.reading ?? "").trim();
  const confidence = CONFIDENCE_MAP[data.confidence ?? "low"] ?? 30;

  const match = rawText.replace(/[\s]/g, "").replace(/,/g, ".").match(/\d+(?:\.\d+)?/);
  if (!match) {
    return { value: null, raw: rawText, confidence: 0, decimalInferred: false };
  }

  // drop leading zeros (0045826 -> 45826) but keep "0.5"
  const token = match[0].replace(/^0+(?=\d)/, "");
  const { value, inferred } = applyDecimalHint(token, previousReading);

  return {
    value: Number.isFinite(value) ? value : null,
    raw: rawText,
    confidence,
    decimalInferred: inferred,
  };
}