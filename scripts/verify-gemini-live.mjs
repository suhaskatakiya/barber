/**
 * Guarded manual live Gemini verification script.
 * NEVER runs automatically, NEVER reads .env.local, and NEVER prints API keys or raw image bytes.
 *
 * Usage (explicit owner authorization required):
 *   ALLOW_LIVE_GEMINI_TEST=true IMAGE_PROVIDER=gemini GEMINI_API_KEY=<key> \
 *     node scripts/verify-gemini-live.mjs --image path/to/consented-test.jpg
 */
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import sharp from "sharp";

const SAFE_MODEL_ID_PATTERN = /^[a-zA-Z0-9._-]+$/;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_DIMENSION = 1024;
const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function getArgValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return null;
  return process.argv[idx + 1];
}

async function main() {
  if (process.env.ALLOW_LIVE_GEMINI_TEST !== "true") {
    console.error(
      "Refusing to run: set ALLOW_LIVE_GEMINI_TEST=true explicitly to authorize a live billable API call."
    );
    process.exit(1);
  }

  if ((process.env.IMAGE_PROVIDER || "").trim().toLowerCase() !== "gemini") {
    console.error("Refusing to run: IMAGE_PROVIDER must be explicitly set to 'gemini'.");
    process.exit(1);
  }

  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    console.error(
      "Refusing to run: GEMINI_API_KEY is not set in the current shell environment."
    );
    process.exit(1);
  }

  const imagePathArg = getArgValue("--image");
  if (!imagePathArg) {
    console.error("Usage: node scripts/verify-gemini-live.mjs --image <path>");
    process.exit(1);
  }

  const resolvedPath = path.resolve(imagePathArg);
  if (!fs.existsSync(resolvedPath)) {
    console.error("Test image file does not exist.");
    process.exit(1);
  }

  const ext = path.extname(resolvedPath).toLowerCase();
  const mimeType = EXT_TO_MIME[ext];
  if (!mimeType) {
    console.error("Only .jpg, .jpeg, .png, and .webp test images are supported.");
    process.exit(1);
  }

  const inputBytes = fs.readFileSync(resolvedPath);
  if (inputBytes.byteLength > MAX_IMAGE_BYTES) {
    console.error("Test image exceeds 4 MB cap.");
    process.exit(1);
  }

  const meta = await sharp(inputBytes, { failOn: "error", animated: false }).metadata();
  if (
    !meta.width ||
    !meta.height ||
    meta.width > MAX_DIMENSION ||
    meta.height > MAX_DIMENSION
  ) {
    console.error(
      `Test image must decode cleanly and be at most ${MAX_DIMENSION}x${MAX_DIMENSION}px.`
    );
    process.exit(1);
  }

  const configuredModel = (process.env.GEMINI_IMAGE_MODEL || "").trim();
  const model =
    configuredModel && SAFE_MODEL_ID_PATTERN.test(configuredModel)
      ? configuredModel
      : "gemini-nano-banana-2.1";

  console.log("\nBeardBrief guarded live Gemini connectivity check");
  console.log(`Model: ${model}`);
  console.log(
    `Input: ${path.basename(resolvedPath)} (${meta.width}x${meta.height}, ${inputBytes.byteLength} bytes)`
  );
  console.log("Calls: 1 generateContent request (store: false, 1K, 3:4)");
  console.log("Privacy: ensure you have explicit consent for this test image.");
  console.log("Note: store:false is NOT a Zero Data Retention guarantee.");

  const rl = readline.createInterface({ input, output });
  let answer = "";
  try {
    answer = await rl.question('\nType "yes" to send 1 live API request: ');
  } finally {
    rl.close();
  }

  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Canceled. Zero API calls were made.");
    return;
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  const startedAt = Date.now();

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        store: false,
        systemInstruction: {
          parts: [
            {
              text: "Edit ONLY the facial hair (beard and mustache area). Keep face shape, skin tone, hair, eyes, lighting, pose, and background completely unchanged.",
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: inputBytes.toString("base64"),
                },
              },
              {
                text: "Target beard length: short beard. Target beard shape: rounded.",
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: "3:4",
            imageSize: "1K",
          },
        },
      }),
      signal: controller.signal,
    });

    const durationMs = Date.now() - startedAt;
    if (!response.ok) {
      console.error(`FAIL: upstream HTTP ${response.status} (${durationMs}ms)`);
      process.exit(1);
    }

    const payload = await response.json();
    const part = payload?.candidates?.[0]?.content?.parts?.find(
      (p) => p?.inlineData?.data || p?.inline_data?.data
    );
    const inline = part?.inlineData ?? part?.inline_data;
    if (!inline?.data) {
      console.error(`FAIL: no image returned (${durationMs}ms)`);
      process.exit(1);
    }

    const outBytes = Buffer.from(String(inline.data).replace(/\s+/g, ""), "base64");
    const outMeta = await sharp(outBytes, {
      failOn: "error",
      animated: false,
    }).metadata();
    console.log(
      `OK: HTTP 200 (${durationMs}ms) | decoded output ${outMeta.format} ${outMeta.width}x${outMeta.height} (${outBytes.byteLength} bytes) | store:false sent`
    );
  } finally {
    clearTimeout(timer);
  }
}

main().catch(() => {
  console.error("FAIL: unexpected error (details suppressed to prevent secret leakage).");
  process.exit(1);
});
