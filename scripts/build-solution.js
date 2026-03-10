#!/usr/bin/env node
/**
 * build-solution.js
 * ─────────────────
 * Builds and packages the EditableGridView PCF control into a Power Platform
 * managed solution ZIP file that can be imported directly into any
 * Power Platform / Dataverse environment.
 *
 * Usage:
 *   node scripts/build-solution.js
 *
 * Output:
 *   dist/EditableGridView_1_0_0_0_managed.zip
 */

"use strict";

const { execSync } = require("child_process");
const fs = require("fs");
const path = require("path");

// ─── Paths ────────────────────────────────────────────────────────────────────
const ROOT = path.resolve(__dirname, "..");
const BUILD_OUT = path.join(ROOT, "out", "controls", "EditableGridView");
const SOLUTION_SRC = path.join(ROOT, "Solution");
const DIST_DIR = path.join(ROOT, "dist");
const SOLUTION_NAME = "EditableGridView_1_0_0_0_managed";
const SOLUTION_ZIP = path.join(DIST_DIR, `${SOLUTION_NAME}.zip`);

// The PCF control folder inside the solution zip must be
//   Controls/<Namespace>.<Constructor>/
const CONTROL_FOLDER = "Controls/TSematho.EditableGridView";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function log(msg) {
  process.stdout.write(`[build-solution] ${msg}\n`);
}

function die(msg) {
  process.stderr.write(`[build-solution] ERROR: ${msg}\n`);
  process.exit(1);
}

function run(cmd, opts = {}) {
  log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", cwd: ROOT, ...opts });
}

/**
 * Recursively copy a directory.
 */
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Add all files under `baseDir` into a zip archive.
 * Uses the system `zip` command (available on macOS, Linux, and WSL).
 * Falls back to Python's zipfile module if `zip` is unavailable.
 */
function packZip(zipPath, sourceDir) {
  // Gather all files relative to sourceDir
  const entries = [];

  function walk(dir, rel) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else {
        entries.push(relPath);
      }
    }
  }

  walk(sourceDir, "");

  // Try system zip
  try {
    execSync("zip --version", { stdio: "ignore" });
    // zip command: cd into sourceDir so paths are relative
    const fileList = entries.map((e) => `"${e}"`).join(" ");
    execSync(`zip -r "${zipPath}" ${fileList}`, {
      cwd: sourceDir,
      stdio: "inherit",
    });
    return;
  } catch {
    // fall through to Python
  }

  // Fallback: Python zipfile
  try {
    execSync("python3 --version", { stdio: "ignore" });
    const script = [
      "import zipfile, os, sys",
      "src = sys.argv[1]",
      "dst = sys.argv[2]",
      "with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:",
      "    for root, dirs, files in os.walk(src):",
      "        for f in files:",
      "            fp = os.path.join(root, f)",
      "            arcname = os.path.relpath(fp, src)",
      "            z.write(fp, arcname)",
    ].join("; ");
    execSync(`python3 -c "${script}" "${sourceDir}" "${zipPath}"`, {
      stdio: "inherit",
    });
    return;
  } catch {
    // fall through
  }

  die(
    "Neither `zip` nor `python3` is available. " +
      "Please install one of them to pack the solution."
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

log("Starting managed solution build...");

// 1. Run pcf-scripts production build
log("Step 1/4 — Compiling PCF control (production)...");
run("npm run build");

// Verify bundle was produced
if (!fs.existsSync(path.join(BUILD_OUT, "bundle.js"))) {
  die(`PCF build did not produce bundle.js in ${BUILD_OUT}`);
}

// 2. Assemble staging directory
log("Step 2/4 — Assembling solution staging directory...");

const STAGING = path.join(ROOT, ".solution-staging");
if (fs.existsSync(STAGING)) fs.rmSync(STAGING, { recursive: true, force: true });
fs.mkdirSync(STAGING, { recursive: true });

// Copy solution XML files
for (const file of ["solution.xml", "[Content_Types].xml"]) {
  const src = path.join(SOLUTION_SRC, file);
  if (!fs.existsSync(src)) die(`Missing solution file: ${src}`);
  fs.copyFileSync(src, path.join(STAGING, file));
  log(`  copied ${file}`);
}

// Copy compiled PCF control files into Controls/<NS>.<Control>/
const controlDest = path.join(STAGING, CONTROL_FOLDER);
copyDir(BUILD_OUT, controlDest);
log(`  copied compiled control to ${CONTROL_FOLDER}/`);

// 3. List what is in staging
log("Step 3/4 — Staging directory contents:");
function listDir(dir, prefix = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    log(`  ${rel}${entry.isDirectory() ? "/" : ""}`);
    if (entry.isDirectory()) listDir(path.join(dir, entry.name), rel + "/");
  }
}
listDir(STAGING);

// 4. Pack into ZIP
log("Step 4/4 — Packing into managed solution ZIP...");
fs.mkdirSync(DIST_DIR, { recursive: true });
if (fs.existsSync(SOLUTION_ZIP)) fs.rmSync(SOLUTION_ZIP);
packZip(SOLUTION_ZIP, STAGING);

// Clean up staging
fs.rmSync(STAGING, { recursive: true, force: true });

const sizeKb = (fs.statSync(SOLUTION_ZIP).size / 1024).toFixed(1);
log("");
log("SUCCESS  Managed solution ready:");
log(`         dist/${SOLUTION_NAME}.zip  (${sizeKb} KB)`);
log("");
log("Import this file into your Power Platform environment:");
log("  https://make.powerapps.com > Solutions > Import solution");
