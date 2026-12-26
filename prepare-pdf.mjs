import { cpSync, mkdirSync } from "node:fs";
const source = "node_modules/pdfjs-dist",
  dest = "public/pdfjs";
mkdirSync(dest, { recursive: true });
for (const name of ["cmaps", "standard_fonts", "iccs", "wasm", "LICENSE"]) {
  cpSync(source + "/" + name, dest + "/" + name, { recursive: true });
}
cpSync(source + "/legacy/build/pdf.worker.min.mjs", dest + "/worker.mjs");
