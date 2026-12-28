#!/usr/bin/env node
/* Bundle the ES-module browser entry and inline every runtime asset into one portable HTML file. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const TOOLS = path.dirname(fileURLToPath(import.meta.url));
const SIM = path.resolve(TOOLS, "..");
const SRC = path.join(SIM, "src");
const OUT = path.join(SIM, "build", "standalone-app.html");
// Legacy preset input for build_legacy_presets.mjs; not a browser asset.
const SOURCE_ONLY = "assets/legacy/";
const ENTRY_REL = "ui/main.js";
const SOURCE_TAG_REG =
  /<script\b[^>]*\bsrc="(\.\/src\/[^"]+)"[^>]*>\s*<\/script>|<link\b[^>]*\bhref="(\.\/src\/[^"]+)"[^>]*>/g;
const MODULE_ATTR_REG = /\btype\s*=\s*["']module["']/;

function walkFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function relativeToSrc(filePath) {
  return path.relative(SRC, filePath).split(path.sep).join("/");
}

function stripLineComment(line) {
  let quote = null;
  for (let i = 0; i < line.length - 1; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    } else if (ch === "/" && line[i + 1] === "/") {
      return line.slice(0, i);
    }
  }
  return line;
}

function oneLineScript(text) {
  const oneLine = text.split(/\r?\n/).map(stripLineComment).join("");
  return oneLine.replaceAll("</script", "<\\/script");
}

function oneLineStyle(text) {
  return text.replace(/\r?\n/g, " ").trim();
}

function resolveAsset(ref) {
  const absolute = path.resolve(SIM, ref);
  const relative = relativeToSrc(absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("src reference escapes src/: " + ref);
  }
  return { absolute, relative };
}

async function bundleEntry() {
  const result = await esbuild.build({
    absWorkingDir: SIM,
    entryPoints: ["src/" + ENTRY_REL],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    charset: "utf8",
    metafile: true,
    logLevel: "silent",
  });
  const output = result.outputFiles[0];
  if (!output) {
    throw new Error("esbuild produced no JavaScript output");
  }
  const inputs = new Set(
    Object.keys(result.metafile.inputs).map((file) => {
      const absolute = path.isAbsolute(file) ? file : path.resolve(SIM, file);
      return path.relative(SIM, absolute).split(path.sep).join("/");
    }),
  );
  return { code: output.text, inputs };
}

async function main() {
  const runtimeFiles = walkFiles(SRC)
    .map(relativeToSrc)
    .filter((relative) => !relative.startsWith(SOURCE_ONLY));
  const bundle = await bundleEntry();
  const withBundle = bundle.code.replaceAll("</script", "<\\/script");
  let html = fs.readFileSync(path.join(SIM, "index.html"), "utf8");
  const used = new Set();
  let moduleEntries = 0;

  html = html.replace(SOURCE_TAG_REG, (tag, scriptRef, linkRef) => {
    const ref = scriptRef || linkRef;
    const { absolute, relative } = resolveAsset(ref);
    if (!fs.existsSync(absolute)) {
      throw new Error("Referenced src file is missing: " + ref);
    }
    used.add(relative);
    const text = fs.readFileSync(absolute, "utf8");
    if (scriptRef) {
      if (!relative.endsWith(".js")) {
        throw new Error("Only JavaScript scripts can be inlined as <script>: " + ref);
      }
      if (MODULE_ATTR_REG.test(tag)) {
        if (relative !== ENTRY_REL) {
          throw new Error("Unexpected module entry: " + ref + "; expected src/" + ENTRY_REL);
        }
        moduleEntries++;
        return '<script type="module">' + withBundle + "</script>";
      }
      return "<script>" + oneLineScript(text) + "</script>";
    }
    if (!relative.endsWith(".css")) {
      throw new Error("Only CSS stylesheets can be inlined as <style>: " + ref);
    }
    return "<style>" + oneLineStyle(text) + "</style>";
  });

  if (moduleEntries !== 1) {
    throw new Error("index.html must reference exactly one module entry: src/" + ENTRY_REL);
  }
  const uncovered = [];
  for (const relative of runtimeFiles) {
    const moduleFile = /^(pk|ui|reference)\//.test(relative);
    if (moduleFile) {
      if (!bundle.inputs.has("src/" + relative)) {
        uncovered.push(relative);
      }
    } else if (!used.has(relative)) {
      uncovered.push(relative);
    }
  }
  if (uncovered.length) {
    throw new Error("src files not included in the build: " + JSON.stringify(uncovered));
  }
  const external = html.match(/(?:src|href)="\.\/src\/[^"]*"/g) || [];
  if (external.length) {
    throw new Error("Not all external src assets were inlined: " + JSON.stringify(external));
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html, "utf8");
  console.log(
    "wrote",
    OUT,
    fs.statSync(OUT).size,
    "bytes",
    "bundled",
    bundle.inputs.size,
    "JS modules;",
    "inlined",
    used.size,
    "direct src files",
  );
}

await main();
