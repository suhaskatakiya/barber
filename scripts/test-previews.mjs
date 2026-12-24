import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const SAMPLES_DIR = path.join(process.cwd(), "tests", "samples");
const OUTPUT_DIR = path.join(process.cwd(), "tests", "output");
const API_URL = process.env.PREVIEW_API_URL || "http://127.0.0.1:3000/api/preview";
const MAX_SAMPLES = 6;
const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};
const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function parseDataUrlOutput(dataUrl) {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    buffer: Buffer.from(match[2], "base64"),
  };
}

async function main() {
  if (!fs.existsSync(SAMPLES_DIR)) {
    fs.mkdirSync(SAMPLES_DIR, { recursive: true });
    console.log(`Created ${SAMPLES_DIR}.`);
    console.log(
      `Add up to ${MAX_SAMPLES} JPEG/PNG/WebP photos (max 1024px) there and re-run: npm run test:previews`
    );
    return;
  }

  const allFiles = fs
    .readdirSync(SAMPLES_DIR)
    .filter((name) => Boolean(EXT_TO_MIME[path.extname(name).toLowerCase()]))
    .sort();

  if (allFiles.length === 0) {
    console.log(`No sample images found in ${SAMPLES_DIR}.`);
    console.log(`Add up to ${MAX_SAMPLES} JPEG/PNG/WebP photos (max 1024px) and re-run.`);
    return;
  }

  const files = allFiles.slice(0, MAX_SAMPLES);
  if (allFiles.length > MAX_SAMPLES) {
    console.log(
      `Found ${allFiles.length} images; limiting to the first ${MAX_SAMPLES} to control cost.`
    );
  }

  console.log("\nBeardBrief manual preview check");
  console.log(`Target API: ${API_URL}`);
  console.log(`Samples folder: ${SAMPLES_DIR}`);
  console.log(`Output folder: ${OUTPUT_DIR}`);
  console.log(`Estimated API calls: ${files.length} (1 preview per image)`);
  console.log("Files:");
  files.forEach((file, idx) => console.log(`  ${idx + 1}. ${file}`));
  console.log(
    "\nNote: Make sure the local dev server is running (npm run dev) and inspect outputs manually."
  );

  const rl = readline.createInterface({ input, output });
  let answer = "";
  try {
    answer = await rl.question('\nType "yes" to proceed (anything else cancels): ');
  } finally {
    rl.close();
  }

  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Canceled. Zero API calls were made.");
    return;
  }

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const sessionUrl = API_URL.replace(/\/api\/preview\/?$/, "/api/session");
  const consentUrl = API_URL.replace(/\/api\/preview\/?$/, "/api/consent");
  const targetOrigin = new URL(API_URL).origin;

  const preferences = {
    length: process.env.SAMPLE_LENGTH || "short",
    shape: process.env.SAMPLE_SHAPE || "rounded",
    upkeep: process.env.SAMPLE_UPKEEP || "5",
    neckline: process.env.SAMPLE_NECKLINE || "two-finger-above-adams-apple",
    cheekline: process.env.SAMPLE_CHEEKLINE || "soft-clean",
    notes: "",
  };

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const filePath = path.join(SAMPLES_DIR, file);
    const ext = path.extname(file).toLowerCase();
    const mimeType = EXT_TO_MIME[ext];
    const bytes = fs.readFileSync(filePath);
    const dataUrl = `data:${mimeType};base64,${bytes.toString("base64")}`;
    const startedAt = Date.now();

    try {
      // Request a fresh server-managed session cookie for each independent sample.
      let cookieHeader = "";
      try {
        const sessRes = await fetch(sessionUrl, {
          method: "GET",
          headers: { Origin: targetOrigin },
        });
        const setCookie = sessRes.headers.get("set-cookie");
        if (setCookie) {
          cookieHeader = setCookie.split(";")[0];
        }
      } catch {
        // Proceed; /api/consent can also issue a cookie if reachable.
      }

      // Record session-bound consent before requesting a preview.
      const consentRes = await fetch(consentUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: targetOrigin,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({
          isAdult18Plus: true,
          briefOnlyConsent: true,
        }),
      });
      const consentSetCookie = consentRes.headers.get("set-cookie");
      if (consentSetCookie) {
        cookieHeader = consentSetCookie.split(";")[0];
      }

      if (!consentRes.ok) {
        console.error(
          `[${i + 1}/${files.length}] ${file} -> ERROR (consent_${consentRes.status})`
        );
        continue;
      }

      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: targetOrigin,
          ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
        body: JSON.stringify({
          consent: {
            isAdult18Plus: true,
            briefOnlyConsent: true,
          },
          optionVariant: "primary",
          isRetry: false,
          frontPhoto: { dataUrl },
          preferences,
        }),
      });

      const durationMs = Date.now() - startedAt;
      const json = await response.json();

      if (!response.ok || !json?.option?.frontImageUrl) {
        const code = json?.error?.code || "unknown_error";
        console.error(
          `[${i + 1}/${files.length}] ${file} -> ERROR (${response.status}, ${code}, ${durationMs}ms)`
        );
        continue;
      }

      const parsedOut = parseDataUrlOutput(json.option.frontImageUrl);
      if (!parsedOut) {
        console.error(
          `[${i + 1}/${files.length}] ${file} -> ERROR (invalid_output_data_url, ${durationMs}ms)`
        );
        continue;
      }

      const baseName = path.basename(file, ext);
      const outExt = MIME_TO_EXT[parsedOut.mimeType] || ".png";
      const outPath = path.join(OUTPUT_DIR, `${baseName}-preview${outExt}`);
      fs.writeFileSync(outPath, parsedOut.buffer);

      console.log(
        `[${i + 1}/${files.length}] ${file} -> OK (${json.provider}, ${durationMs}ms) saved ${path.basename(outPath)}`
      );
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const msg = err instanceof Error ? err.message : "Request failed";
      console.error(
        `[${i + 1}/${files.length}] ${file} -> ERROR (${msg}, ${durationMs}ms)`
      );
    }
  }

  console.log(`\nDone. Review saved images in ${OUTPUT_DIR}.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "Unexpected error");
  process.exit(1);
});
