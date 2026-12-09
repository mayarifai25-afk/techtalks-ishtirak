// Path: app/api/worker/meter-readings/ocr/route.ts
// Reads the number on a meter photo using the Gemini API (key stays on the server).
// If Gemini is overloaded (503) it retries once, then falls back to a second model.
import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

// Both can be changed from .env.local without touching the code
const PRIMARY_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-2.5-flash";

const ATTEMPT_TIMEOUT_MS = 20_000;
const RETRYABLE = new Set([500, 502, 503, 504]);

const PROMPT = `You are reading a utility meter (water or electricity) from a photo.
Find the main counter display (LCD / 7-segment / mechanical digits) and read ALL the digits shown, left to right.
Rules:
- Return only digits, plus a decimal point ONLY if you can actually see one (or if the last digits are clearly a separate decimal part, e.g. red digits).
- Do not include units (m3, kWh), serial numbers, barcodes or any other text.
- Keep leading zeros out of the answer unless the whole value is zero.
- If the display is not readable, return an empty string for "reading".
- "confidence" is "high" if every digit is clear, "medium" if some digits are slightly unclear, "low" if you are guessing.`;

function isWorker(session: { user: { role?: unknown } } | null) {
  return (
    !!session && String(session.user.role ?? "").toUpperCase() === "WORKER"
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type GeminiResponse = {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
};

type CallResult =
  | { ok: true; data: GeminiResponse }
  | { ok: false; status: number };

async function callGemini(
  model: string,
  apiKey: string,
  mimeType: string,
  base64: string,
  thinking: Record<string, unknown>
): Promise<CallResult> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: {
            temperature: 0,
            thinkingConfig: thinking,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                reading: { type: "STRING" },
                confidence: {
                  type: "STRING",
                  enum: ["high", "medium", "low"],
                },
              },
              required: ["reading", "confidence"],
            },
          },
        }),
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      }
    );

    if (!res.ok) {
      console.error(`Gemini OCR error (${model}):`, res.status, await res.text());
      return { ok: false, status: res.status };
    }
    return { ok: true, data: (await res.json()) as GeminiResponse };
  } catch (err) {
    console.error(`Gemini OCR request failed (${model}):`, err);
    // timeout or network problem
    return { ok: false, status: 504 };
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session || !isWorker(session)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error("GEMINI_API_KEY is missing");
      return NextResponse.json(
        { error: "OCR is not configured" },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const photo = formData.get("photo");

    if (!(photo instanceof File) || photo.size === 0) {
      return NextResponse.json({ error: "Photo is required" }, { status: 400 });
    }
    if (!ALLOWED_MIME_TYPES.has(photo.type)) {
      return NextResponse.json(
        { error: "Only JPG and PNG images are supported" },
        { status: 400 }
      );
    }
    if (photo.size > MAX_PHOTO_BYTES) {
      return NextResponse.json(
        { error: "Photo must be 5 MB or smaller" },
        { status: 400 }
      );
    }

    const base64 = Buffer.from(await photo.arrayBuffer()).toString("base64");

    // 1) primary model  2) primary again if it was only busy  3) fallback model
    let result = await callGemini(
      PRIMARY_MODEL,
      apiKey,
      photo.type,
      base64,
      { thinkingLevel: "low" }
    );

    if (!result.ok && RETRYABLE.has(result.status)) {
      await sleep(1500);
      result = await callGemini(PRIMARY_MODEL, apiKey, photo.type, base64, {
        thinkingLevel: "low",
      });
    }

    if (!result.ok && FALLBACK_MODEL && FALLBACK_MODEL !== PRIMARY_MODEL) {
      result = await callGemini(FALLBACK_MODEL, apiKey, photo.type, base64, {
        thinkingBudget: 0,
      });
    }

    if (!result.ok) {
      if (result.status === 429) {
        return NextResponse.json(
          { error: "OCR limit reached, enter the reading manually" },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          error:
            "OCR service is busy right now, try again in a minute or enter the reading manually",
        },
        { status: 503 }
      );
    }

    const text = (result.data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("");

    let parsed: { reading?: string; confidence?: string } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      console.error("Gemini returned non-JSON:", text);
    }

    return NextResponse.json({
      reading: String(parsed.reading ?? "").trim(),
      confidence: parsed.confidence ?? "low",
    });
  } catch (err) {
    console.error("POST /api/worker/meter-readings/ocr error:", err);
    return NextResponse.json({ error: "OCR failed" }, { status: 500 });
  }
}