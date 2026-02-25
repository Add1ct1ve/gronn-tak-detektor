import { chromium } from "playwright";

const BASE = "http://localhost:3000";

async function main() {
  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // 1. Go to dashboard and seed data if needed
  console.log("Opening dashboard...");
  await page.goto(BASE);
  await page.waitForLoadState("domcontentloaded");

  const seedButton = page.getByRole("button", { name: "Seed test data" });
  if (await seedButton.isVisible()) {
    console.log("Seeding test data...");
    await seedButton.click();
    await page.waitForLoadState("domcontentloaded");
    console.log("Seeded!");
  } else {
    console.log("Test data already seeded.");
  }

  // 2. Navigate to scan page
  console.log("Navigating to scan page...");
  await page.click('a[href="/scan"]');
  await page.waitForLoadState("domcontentloaded");

  // 3. Select Bjørvika (smallest area for quick test)
  console.log("Selecting Bjørvika area...");
  await page.selectOption("select", { label: "Bjørvika" });

  // 4. Set threshold to 0.25 (slightly lower to catch more candidates)
  const slider = page.locator('input[type="range"]');
  await slider.fill("0.25");

  // 5. Start the scan
  console.log("Starting scan on Bjørvika...");
  await page.click('button:has-text("Start Scan")');

  // 6. Wait for scan to complete - monitor progress
  console.log("Waiting for scan to complete (this may take a while)...");
  console.log("The scanner fetches buildings from WFS, then processes each with WMS imagery.");
  console.log("Watch the progress bar on the page.\n");

  // Wait up to 10 minutes for the scan to finish
  try {
    await page.waitForFunction(
      () => {
        const badge = document.querySelector(
          '[class*="rounded-full"]'
        );
        if (!badge) return false;
        const text = badge.textContent?.trim().toLowerCase() ?? "";
        return (
          text === "completed" || text === "failed" || text === "cancelled"
        );
      },
      { timeout: 600_000, polling: 2000 }
    );
  } catch {
    console.log("Scan timed out or still running after 10 minutes.");
  }

  const status = await page
    .locator('[class*="rounded-full"]')
    .first()
    .textContent();
  console.log(`\nScan status: ${status}`);

  // 7. Check results
  console.log("\nNavigating to results...");
  await page.click('a[href="/results"]');
  await page.waitForLoadState("domcontentloaded");
  await page.waitForTimeout(2000);

  // Take a screenshot
  await page.screenshot({ path: "data/scan-results.png", fullPage: true });
  console.log("Screenshot saved to data/scan-results.png");

  // Keep browser open for user to explore
  console.log("\nBrowser is open for you to explore. Press Ctrl+C to close.");
  await page.waitForTimeout(600_000);

  await browser.close();
}

main().catch((err) => {
  console.error("Error:", err);
  process.exit(1);
});
