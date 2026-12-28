#!/usr/bin/env node
/* Inline every runtime asset under src/ into one portable HTML file (works from file://). */
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const TOOLS = __dirname;
const SIM = path.resolve(TOOLS, "..");
const SRC = path.join(SIM, "src");
const OUT = path.join(SIM, "build", "standalone-app.html");
// Legacy preset input for build_legacy_presets.mjs; not a browser asset.
const SOURCE_ONLY = "assets/legacy/";
const SOURCE_REG = /<script\b[^>]*\bsrc="(\.\/src\/[^"]+)"[^>]*>\s*<\/script>|<link\b[^>]*\bhref="(\.\/src\/[^"]+)"[^>]*>/g;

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

function main() {
  const runtimeFiles = walkFiles(SRC).filter((file) => !relativeToSrc(file).startsWith(SOURCE_ONLY));
  const byRelative = new Map(runtimeFiles.map((file) => [relativeToSrc(file), file]));
  let html = fs.readFileSync(path.join(SIM, "index.html"), "utf8");
  const used = new Set();

  html = html.replace(SOURCE_REG, (tag, scriptRef, linkRef) => {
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
      return "<script>" + oneLineScript(text) + "</script>";
    }
    if (!relative.endsWith(".css")) {
      throw new Error("Only CSS stylesheets can be inlined as <style>: " + ref);
    }
    return "<style>" + oneLineStyle(text) + "</style>";
  });

  const unused = [...byRelative.keys()].filter((relative) => !used.has(relative));
  if (unused.length) {
    throw new Error("src files not referenced by index.html: " + JSON.stringify(unused));
  }
  const external = html.match(/(?:src|href)="\.\/src\/[^"]*"/g) || [];
  if (external.length) {
    throw new Error("Not all external src assets were inlined: " + JSON.stringify(external));
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html, "utf8");
  console.log("wrote", OUT, fs.statSync(OUT).size, "bytes", "inlined", used.size, "src files");
}

main();
