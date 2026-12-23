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
    const seenSessionIds = new Set<string>();

    await page.route("**/api/preview", async (route) => {
      apiCallCount += 1;
      const body = route.request().postDataJSON() as {
        sessionId: string;
        optionVariant: "primary" | "softer";
        frontPhoto: { dataUrl: string };
      };
      seenSessionIds.add(body.sessionId);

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
    expect(seenSessionIds.size).toBe(1);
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
});
