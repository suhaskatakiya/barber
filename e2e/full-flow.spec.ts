import path from "path";
import { expect, test } from "@playwright/test";

const frontFixture = path.join(__dirname, "fixtures", "sample-front.png");
const sideFixture = path.join(__dirname, "fixtures", "sample-side.png");

test.describe("BeardBrief full mobile flow", () => {
  test("completes landing to printable brief, verifies per-option retry state, and clears photos on delete/refresh", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Landing page & region manual override
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Tell your barber exactly what you want." })
    ).toBeVisible();

    await page.getByLabel("Region & currency").selectOption("IN");
    await expect(page.getByText("India DPDP")).toBeVisible();
    await expect(page.getByText(/Planned:.*\(INR\)/)).toBeVisible();

    // 2. Start & consent gating
    await page.getByRole("link", { name: "Start my brief" }).click();
    await expect(page).toHaveURL(/\/start$/);
    await expect(
      page.locator("main").getByText("India DPDP", { exact: true })
    ).toBeVisible();

    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText("18+");

    const marketingCheckbox = page.getByRole("checkbox", {
      name: /Optional: Allow my photos/,
    });
    await expect(marketingCheckbox).not.toBeChecked();

    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();

    // 3. Capture: upload front & 45° side via file fallback
    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await expect(page.getByText("EXIF stripped · In memory")).toHaveCount(2);

    // Ensure no photo data leaks into browser storage
    const storageCounts = await page.evaluate(() => ({
      local: window.localStorage.length,
      session: window.sessionStorage.length,
    }));
    expect(storageCounts.local).toBe(0);
    expect(storageCounts.session).toBe(0);

    await page.getByRole("button", { name: "Continue to preferences" }).click();

    // 4. Preferences
    await expect(page).toHaveURL(/\/preferences$/, { timeout: 15000 });
    await page.getByRole("radio", { name: /Medium/ }).check();
    await page.getByRole("radio", { name: /Boxed/ }).check();
    await page.getByRole("radio", { name: /5 min\/day/ }).check();
    await page.getByLabel("Extra notes for your barber").fill("Keep mustache off lip.");
    await page.getByRole("button", { name: "Generate previews" }).click();

    // 5. Previews: verify two labeled illustrative options + individual retry flow
    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Option A:/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Option B:/ })).toBeVisible();
    await expect(page.getByText("Illustrative preview").first()).toBeVisible();
    await expect(page.getByText("What your barber should check in person")).toBeVisible();

    // Verify no attractiveness score language anywhere on previews
    const previewsText = (await page.locator("main").innerText()).toLowerCase();
    expect(previewsText).not.toMatch(/attractiveness|\/10|star rating|best match/);

    // Trigger simulated failure for both options
    await page.getByRole("button", { name: "Test retry state" }).click();
    await expect(
      page.locator("main").getByText("Could not generate previews")
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Option A could not be generated" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Option B could not be generated" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry Option A" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry Option B" })).toBeVisible();

    // Retry Option A only -> partial success keeps Option A usable while Option B stays failed
    await page.getByRole("button", { name: "Retry Option A" }).click();
    await expect(page.getByRole("heading", { name: /Option A:/ })).toBeVisible();
    await expect(
      page.locator("main").getByText(/One preview loaded successfully/)
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Option B could not be generated" })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry Option B" })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "View printable brief" })
    ).toBeEnabled();

    // Retry Option B individually -> both options restored
    await page.getByRole("button", { name: "Retry Option B" }).click();
    await expect(page.getByRole("heading", { name: /Option B:/ })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /could not be generated/ })
    ).toHaveCount(0);

    // Select Option B and proceed to printable brief
    await page.getByRole("button", { name: "Use this option" }).click();
    await page.getByRole("button", { name: "View printable brief" }).click();

    // 6. Brief page (reflects chosen Option B: Medium Rounded softer edges)
    await expect(page).toHaveURL(/\/brief$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: /Medium Rounded Beard/ })
    ).toBeVisible();
    await expect(page.getByText("Keep mustache off lip.")).toBeVisible();
    await expect(page.getByText("Plain-language instruction")).toBeVisible();
    await expect(page.getByText("Illustrative preview").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();

    // Delete photos leaves no data behind even after refresh
    await page.getByRole("button", { name: "Delete my photos" }).click();
    await expect(page).toHaveURL(/\/capture$/);
    await expect(page.getByRole("status")).toContainText("deleted from memory");
    await expect(page.getByText("EXIF stripped · In memory")).toHaveCount(0);

    await page.reload();
    await expect(page.getByText("EXIF stripped · In memory")).toHaveCount(0);
    await page.goto("/brief");
    await expect(page.getByRole("heading", { name: "No brief ready yet" })).toBeVisible();
  });

  test("preserves Option A on initial partial success and sends one retry for Option B", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const retryRequests: Array<{ optionVariant?: string; isRetry?: boolean }> = [];
    let failedInitialB = false;

    await page.route("**/api/preview", async (route) => {
      const body = route.request().postDataJSON() as {
        optionVariant?: string;
        isRetry?: boolean;
      };

      if (body.isRetry) {
        retryRequests.push({
          optionVariant: body.optionVariant,
          isRetry: body.isRetry,
        });
      }

      if (body.optionVariant === "softer" && !body.isRetry && !failedInitialB) {
        failedInitialB = true;
        await route.fulfill({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({
            provider: "mock",
            error: {
              code: "provider_error",
              message: "Simulated Option B outage.",
            },
          }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto("/start");
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();

    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Continue to preferences" }).click();

    await expect(page).toHaveURL(/\/preferences$/, { timeout: 15000 });
    await page.getByRole("button", { name: "Generate previews" }).click();

    // Partial success on initial load: Option A preserved, Option B failed
    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Option A:/ })).toBeVisible();
    await expect(
      page.locator("main").getByText(/One preview loaded successfully/)
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Option B could not be generated" })
    ).toBeVisible();
    await expect(page.getByText("Simulated Option B outage.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "View printable brief" })
    ).toBeEnabled();

    // Retry Option B sends exactly one retry call for "softer"
    await page.getByRole("button", { name: "Retry Option B" }).click();
    await expect(page.getByRole("heading", { name: /Option B:/ })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /could not be generated/ })
    ).toHaveCount(0);
    expect(retryRequests).toEqual([{ optionVariant: "softer", isRetry: true }]);
  });

  test("preserves session limits across edits after success and Start over without showing stale previews", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    let apiCallCount = 0;
    const bodySessionIds: Array<unknown> = [];

    await page.route("**/api/preview", async (route) => {
      apiCallCount += 1;
      const body = route.request().postDataJSON() as {
        sessionId?: string;
        optionVariant: "primary" | "softer";
        frontPhoto: { dataUrl: string };
      };
      bodySessionIds.push(body.sessionId);

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          provider: "gemini",
          option: {
            id: body.optionVariant === "primary" ? "option-a" : "option-b",
            variant: body.optionVariant,
            title:
              body.optionVariant === "primary"
                ? "Option A: Short · Rounded"
                : "Option B: Short · Full natural (softer edges)",
            summary: "Edited preview",
            illustrativeLabel: "Illustrative preview",
            frontImageUrl: body.frontPhoto.dataUrl,
            guideOverlay: {
              shape: body.optionVariant === "primary" ? "rounded" : "full-natural",
              length: "short",
              neckline: "two-finger-above-adams-apple",
              cheekline: "soft-clean",
            },
            feasibilityNote: "Practical option.",
            checkInPersonItems: ["Density"],
            source: "remote",
          },
          usage: {
            sessionCallsUsed: 2,
            maxSessionCalls: 3,
            retriesUsed: 0,
            retriesRemaining: 1,
          },
        }),
      });
    });

    await page.goto("/start");
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Continue to preferences" }).click();
    await expect(page).toHaveURL(/\/preferences$/, { timeout: 15000 });
    await page.getByRole("button", { name: "Generate previews" }).click();

    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Option A:/ })).toBeVisible();
    expect(apiCallCount).toBe(2);

    // Edit visual preference after success -> allowance notice appears, no stale previews or extra calls
    await page.getByRole("link", { name: "Back to preferences" }).click();
    await expect(page).toHaveURL(/\/preferences$/, { timeout: 15000 });
    await expect(page.getByText(/Preview allowance used for this session/)).toBeVisible();
    await page.getByRole("radio", { name: /Long/ }).check();
    await page.getByRole("button", { name: "Continue to previews" }).click();

    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Preview allowance used for this session" })
    ).toBeVisible();
    await expect(page.getByText(/Previous previews are hidden/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /Option A:/ })).toHaveCount(0);
    expect(apiCallCount).toBe(2);

    // Brief reflects latest Long preference and omits stale Short preview image
    await page.getByRole("button", { name: "Continue to printable brief" }).click();
    await expect(page).toHaveURL(/\/brief$/, { timeout: 15000 });
    await expect(page.getByRole("heading", { name: /Long Rounded Beard/ })).toBeVisible();
    await expect(page.getByText(/Preview image omitted/)).toBeVisible();
    await expect(page.locator("article img")).toHaveCount(0);

    // Start over must preserve the exhausted session limit and never fire new calls
    await page.getByRole("button", { name: "Start over" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("link", { name: "Start my brief" }).click();
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await expect(page.getByText(/Preview allowance used for this session/)).toBeVisible();
    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Continue to preferences" }).click();
    await page.getByRole("button", { name: "Continue to previews" }).click();

    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Preview allowance used for this session" })
    ).toBeVisible();
    expect(apiCallCount).toBe(2);
    // Client never sends sessionId in the JSON body; server owns session cookies.
    expect(bodySessionIds.every((id) => id === undefined)).toBe(true);
  });

  test("preserves exhausted limits when editing preferences after failed generation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    let apiCallCount = 0;

    await page.route("**/api/preview", async (route) => {
      apiCallCount += 1;
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({
          provider: "gemini",
          error: {
            code: "provider_error",
            message: "Upstream error.",
          },
          usage: {
            sessionCallsUsed: 2,
            maxSessionCalls: 3,
            retriesUsed: 0,
            retriesRemaining: 1,
          },
        }),
      });
    });

    await page.goto("/start");
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Continue to preferences" }).click();
    await page.getByRole("button", { name: "Generate previews" }).click();

    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Option A could not be generated" })
    ).toBeVisible();
    expect(apiCallCount).toBe(2);

    // Edit preferences after failed generation -> no silent quota reset or extra 429 calls
    await page.getByRole("link", { name: "Back to preferences" }).click();
    await expect(page.getByText(/Preview allowance used for this session/)).toBeVisible();
    await page.getByRole("radio", { name: /Medium/ }).check();
    await page.getByRole("button", { name: "Continue to previews" }).click();

    await expect(page).toHaveURL(/\/previews$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: "Preview allowance used for this session" })
    ).toBeVisible();
    expect(apiCallCount).toBe(2);

    await page.getByRole("button", { name: "Continue to printable brief" }).click();
    await expect(page).toHaveURL(/\/brief$/, { timeout: 15000 });
    await expect(
      page.getByRole("heading", { name: /Medium Rounded Beard/ })
    ).toBeVisible();
  });

  test("blocks direct navigation to /capture, /preferences, and /previews without consent", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    let previewCalls = 0;
    await page.route("**/api/preview", async (route) => {
      previewCalls += 1;
      await route.abort();
    });

    for (const routePath of ["/capture", "/preferences", "/previews"]) {
      await page.goto(routePath);
      await expect(
        page.getByRole("heading", { name: "Consent required before continuing" })
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Go to consent step" })).toBeVisible();
      await expect(page.locator("#photo-upload-front")).toHaveCount(0);
    }

    expect(previewCalls).toBe(0);
  });

  test("displays accurate live Gemini disclosure before consent and before photo upload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.route("**/api/health", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          status: "ok",
          imageProvider: "gemini",
          liveProviderConfigured: true,
        }),
      });
    });

    await page.goto("/start");
    await expect(page.getByText("Live AI preview mode (Google Gemini)")).toBeVisible();
    await expect(
      page.getByText(/only your cropped, EXIF-stripped front photo/i)
    ).toBeVisible();
    await expect(
      page.getByText(/does not store your input or output photos/i)
    ).toBeVisible();
    await expect(
      page.getByText(/45° side reference photo stays on your device/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Google's applicable data handling and retention terms/i)
    ).toBeVisible();

    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();

    await expect(page).toHaveURL(/\/capture$/, { timeout: 15000 });
    await expect(page.getByText("Live AI preview mode (Google Gemini)")).toBeVisible();
  });

  test("exposes /privacy and /terms from footer and manages standalone marketing consent revocation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/");
    await page.locator("footer").getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(
      page.getByRole("heading", { name: "BeardBrief Privacy Notice" })
    ).toBeVisible();
    await expect(page.getByText(/Legal Entity Name — Required/)).toBeVisible();
    await expect(page.getByText(/45° side photo is never sent/i)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /United States \(US Privacy Notice/ })
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: /India \(DPDP Act/ })).toBeVisible();

    // Standalone marketing consent starts unchecked, grants, and revokes immediately
    const checkbox = page.getByRole("checkbox", {
      name: /Allow optional marketing use of my photos/i,
    });
    await expect(checkbox).not.toBeChecked();
    await expect(page.getByText("Not granted")).toBeVisible();

    await checkbox.check();
    await expect(
      page.getByText("Granted for this session", { exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Revoke marketing consent" }).click();
    await expect(checkbox).not.toBeChecked();
    await expect(
      page.getByText("Optional marketing consent revoked immediately.")
    ).toBeVisible();

    // Reload resets memory-only marketing consent to Not granted
    await checkbox.check();
    await page.reload();
    await expect(
      page.getByRole("checkbox", { name: /Allow optional marketing use of my photos/i })
    ).not.toBeChecked();

    // Terms page reachable from footer
    await page.locator("footer").getByRole("link", { name: "Terms" }).click();
    await expect(page).toHaveURL(/\/terms$/);
    await expect(
      page.getByRole("heading", { name: "BeardBrief Terms of Use" })
    ).toBeVisible();
    await expect(page.getByText(/18\+ only/i).first()).toBeVisible();
    await expect(
      page.getByText("[Governing Country / State — Required]", { exact: true })
    ).toBeVisible();
  });

  test("serves hardened security headers on pages and no-store cache headers on APIs", async ({
    page,
  }) => {
    const pageRes = await page.goto("/");
    expect(pageRes).not.toBeNull();
    const headers = pageRes!.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["permissions-policy"]).toContain("camera=(self)");
    expect(headers["permissions-policy"]).toContain("microphone=()");

    const healthRes = await page.request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    expect(healthRes.headers()["cache-control"]).toContain("no-store");

    const sessionRes = await page.request.get("/api/session");
    expect(sessionRes.status()).toBe(200);
    expect(sessionRes.headers()["cache-control"]).toContain("no-store");
    expect(sessionRes.headers()["set-cookie"]).toContain("HttpOnly");
  });

  test("has no horizontal overflow across 320px to 1440px viewports and supports print preview", async ({
    page,
  }) => {
    const viewports = [
      { width: 320, height: 640 },
      { width: 375, height: 667 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    // Check public routes across every requested viewport
    for (const routePath of ["/", "/start", "/privacy", "/terms"]) {
      await page.goto(routePath);
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1
        );
        expect(overflow, `Overflow on ${routePath} at ${vp.width}px`).toBe(false);
      }
    }

    // Walk flow to /brief and verify responsive layout + print stylesheet
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/start");
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page).toHaveURL(/\/capture$/);

    const captureOverflow320 = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(captureOverflow320, "Overflow on /capture at 320px").toBe(false);

    await page.locator("#photo-upload-front").setInputFiles(frontFixture);
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Continue to preferences" }).click();
    await expect(page).toHaveURL(/\/preferences$/);

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow, `Overflow on /preferences at ${vp.width}px`).toBe(false);
    }

    await page.getByRole("button", { name: "Generate previews" }).click();
    await expect(page).toHaveURL(/\/previews$/);
    await expect(page.getByRole("heading", { name: /Option A:/ })).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow, `Overflow on /previews at ${vp.width}px`).toBe(false);
    }

    await page.getByRole("button", { name: "View printable brief" }).click();
    await expect(page).toHaveURL(/\/brief$/);

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1
      );
      expect(overflow, `Overflow on /brief at ${vp.width}px`).toBe(false);
    }

    // Verify @media print hides interactive chrome and keeps brief content visible
    await page.emulateMedia({ media: "print" });
    await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeHidden();
    await expect(page.getByText("Plain-language instruction")).toBeVisible();
    await expect(page.getByText("Check in person before cutting")).toBeVisible();
    await expect(page.getByText("Illustrative preview").first()).toBeVisible();
    await page.emulateMedia({ media: "screen" });
  });

  test("stops active camera stream tracks immediately on Delete my photos", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const state = { stoppedCount: 0 };
      (window as unknown as { __cameraState: typeof state }).__cameraState = state;
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => {
            const track = {
              kind: "video",
              stop: () => {
                state.stoppedCount += 1;
              },
            };
            return {
              getTracks: () => [track],
            };
          },
        },
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/start");
    await page.getByRole("checkbox", { name: /18 years old or older/ }).check();
    await page
      .getByRole("checkbox", { name: /used only to create my barber brief/ })
      .check();
    await page.getByRole("button", { name: "Continue to photos" }).click();
    await expect(page).toHaveURL(/\/capture$/);

    // Upload a photo so Delete my photos is enabled, and open the camera stream on front card
    await page.locator("#photo-upload-side").setInputFiles(sideFixture);
    await page.getByRole("button", { name: "Use camera" }).first().click();
    await expect(page.getByRole("button", { name: "Cancel camera" })).toBeVisible();

    await page.getByRole("button", { name: "Delete my photos" }).click();
    await expect(page.getByRole("button", { name: "Cancel camera" })).toHaveCount(0);

    const stoppedCount = await page.evaluate(
      () =>
        (window as unknown as { __cameraState: { stoppedCount: number } }).__cameraState
          .stoppedCount
    );
    expect(stoppedCount).toBeGreaterThanOrEqual(1);
  });
});
