import { createRequire } from "node:module";
import { readFile, writeFile } from "node:fs/promises";

// Reproducible browser export of the approved mark, not a redrawn logo.
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
  const source = await readFile(new URL("../../Logo/هُوية بكور_ استمرارية الفجر.png", import.meta.url));
  await page.setContent(`<style>html,body{margin:0;background:transparent}.mark{position:relative;width:512px;height:512px;overflow:hidden;border-radius:26%}.mark img{position:absolute;width:332.11%;max-width:none;height:auto;left:-105.5%;top:-8.03%}</style><div class="mark"><img src="data:image/png;base64,${source.toString("base64")}"></div>`);
  await page.locator("img").evaluate((img) => img.decode());
  const png = await page.locator(".mark").screenshot({ omitBackground: true });
  await writeFile(new URL("../public/brand/bakoor-dawn.png", import.meta.url), png);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img"><title>Bakoor - approved dawn mark</title><desc>Raster-backed SVG. Contains the approved bitmap, not vector paths.</desc><image width="512" height="512" href="data:image/png;base64,${png.toString("base64")}"/></svg>`;
  await writeFile(new URL("../public/brand/bakoor-dawn.svg", import.meta.url), svg);
  console.log("Exported approved mark: PNG and self-contained raster-backed SVG");
} finally { await browser.close(); }
