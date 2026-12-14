import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(
  "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\apps\\web\\package.json"
);
const { chromium } = require("playwright-core");

const outDir = "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\core\\agent";
const pngPath = path.join(outDir, "shomer-256.png");
const icoPath = path.join(outDir, "shomer.ico");

const svgHtml = `<!doctype html>
<html>
<body style="margin:0;padding:0;background:transparent;width:256px;height:256px;display:flex;align-items:center;justify-content:center;">
  <svg width="256" height="256" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="rim" x1="6" y1="4" x2="34" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#34D399" />
        <stop offset="55%" stop-color="#10B981" />
        <stop offset="100%" stop-color="#047857" />
      </linearGradient>
      <linearGradient id="body" x1="20" y1="3" x2="20" y2="37" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#0F291E" />
        <stop offset="100%" stop-color="#05120D" />
      </linearGradient>
    </defs>
    <path d="M20 2.5L5.5 8.2V19.5C5.5 28.5 11.6 35.6 20 38C28.4 35.6 34.5 28.5 34.5 19.5V8.2L20 2.5Z" fill="url(#body)" stroke="url(#rim)" stroke-width="2.2"/>
    <path d="M20 7.8L10.8 11.6V19.2C10.8 25.3 14.8 30.2 20 32.1C25.2 30.2 29.2 25.3 29.2 19.2V11.6L20 7.8Z" fill="#10B981" fill-opacity="0.2" stroke="#34D399" stroke-opacity="0.5" stroke-width="1.2"/>
    <path d="M14.8 19.8L18.4 23.4L25.6 16.0" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
</body>
</html>`;

const browser = await chromium.launch({
  executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 256, height: 256 } });
await page.setContent(svgHtml);
const pngBuf = await page.screenshot({ path: pngPath, omitBackground: true });
await browser.close();

// Build standard Windows PNG-inside-ICO (256x256, 32bpp)
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // Reserved
header.writeUInt16LE(1, 2); // Type = ICO
header.writeUInt16LE(1, 4); // Image count = 1

const entry = Buffer.alloc(16);
entry[0] = 0; // 0 means 256px width
entry[1] = 0; // 0 means 256px height
entry[2] = 0; // Color palette
entry[3] = 0; // Reserved
entry.writeUInt16LE(1, 4); // Color planes
entry.writeUInt16LE(32, 6); // Bits per pixel
entry.writeUInt32LE(pngBuf.length, 8); // Image data size
entry.writeUInt32LE(22, 12); // Offset (6 + 16)

fs.writeFileSync(icoPath, Buffer.concat([header, entry, pngBuf]));
console.log(`Generated ${icoPath} (${pngBuf.length + 22} bytes)`);
