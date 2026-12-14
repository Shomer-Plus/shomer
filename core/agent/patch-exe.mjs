import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(
  "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\apps\\web\\package.json"
);
const { rcedit } = require("rcedit");

const exePath = path.resolve(
  "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\apps\\web\\public\\downloads\\shomer-windows-x64.exe"
);
const icoPath = path.resolve(
  "c:\\Users\\User\\Desktop\\Eliyahu Progress\\Personal Projects\\content-protection\\core\\agent\\shomer.ico"
);

await rcedit(exePath, {
  icon: icoPath,
  "version-string": {
    ProductName: "Shomer",
    FileDescription: "Shomer - On-Device Content Protection",
    CompanyName: "Shomer Community",
    OriginalFilename: "shomer-windows-x64.exe",
    InternalName: "shomer",
  },
  "file-version": "0.1.0.0",
  "product-version": "0.1.0.0",
});

console.log("[Shomer] Embedded Shomer Shield icon & Windows file metadata into shomer-windows-x64.exe!");
