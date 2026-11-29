// Node resolve hooks that mirror Vite's resolution, so tests can import
// modules that use the "@/" alias or extensionless relative imports.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcRoot = new URL("../src/", import.meta.url);

function withExtension(url) {
  if (url.protocol !== "file:") return url.href;
  const path = fileURLToPath(url);
  if (existsSync(path) && !path.endsWith("/") && /\.[cm]?jsx?$/.test(path)) return url.href;
  for (const extension of [".js", ".jsx", "/index.js"]) {
    if (existsSync(path + extension)) return pathToFileURL(path + extension).href;
  }
  return url.href;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    return nextResolve(withExtension(new URL(specifier.slice(2), srcRoot)), context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    return nextResolve(withExtension(new URL(specifier, context.parentURL)), context);
  }
  return nextResolve(specifier, context);
}
