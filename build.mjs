#!/usr/bin/env node

import esbuild from "esbuild";
import fs from "node:fs";
import metaUrlPlugin from "@chialab/esbuild-plugin-meta-url";
import { parse } from "smol-toml";

const dev = process.argv.includes("--dev");
const staging = process.argv.includes("--staging");

const API_URL = dev
  ? "http://localhost:8777"
  : staging
    ? "https://api.archival-staging.dev"
    : "https://api.archival.dev";
// Where the template gallery lives, and where templates.json and the template
// thumbnails are served from. It answers with access-control-allow-origin: *,
// so the mosaic can read the catalog at runtime.
const EDITOR_URL = dev
  ? "http://localhost:8788"
  : staging
    ? "https://editor.archival-staging.dev"
    : "https://editor.archival.dev";
// The carrier in carriers/comments, served beside the site. Override with
// COMMENTS_URL to point a build somewhere else.
const COMMENTS_URL = process.env.COMMENTS_URL ?? "/carriers/comments";
// The carrier in carriers/office-hours, served beside the site. Override with
// OFFICE_HOURS_URL to point a build somewhere else.
const OFFICE_HOURS_URL =
  process.env.OFFICE_HOURS_URL ?? "/carriers/office-hours";
// Turnstile sitekeys are public. The dev value is Cloudflare's published
// always-passes test key:
// https://developers.cloudflare.com/turnstile/troubleshooting/testing/
const TURNSTILE_SITE_KEY = dev
  ? "1x00000000000000000000AA"
  : staging
    ? "0x4AAAAAAEZffDvzgSX4xffU"
    : "0x4AAAAAAEZfb1ZNwVKPq0Eq";

// The English strings the scripts show, read by src/t.ts. A page in another
// language carries its own, written into it by scripts/i18n.mjs.
const STRINGS = parse(fs.readFileSync("objects/t.toml", "utf8")).js ?? {};

const ctx = await esbuild.context({
  entryPoints: {
    main: "src/index.ts",
    "build-with-claude": "src/build-with-claude.ts",
    link: "src/link.ts",
    updates: "src/updates.ts",
    showcase: "src/showcase.ts",
    "office-hours": "src/office-hours.ts",
    "promo-code": "src/promo-code.ts",
    "producthunt-offer": "src/producthunt-offer.ts",
  },
  bundle: true,
  outdir: "dist/scripts",
  plugins: [metaUrlPlugin()],
  define: {
    DEV: dev ? "true" : "false",
    EDITOR_URL: `"${EDITOR_URL}"`,
    API_URL: `"${API_URL}"`,
    TURNSTILE_SITE_KEY: `"${TURNSTILE_SITE_KEY}"`,
    COMMENTS_URL: `"${COMMENTS_URL}"`,
    OFFICE_HOURS_URL: `"${OFFICE_HOURS_URL}"`,
    STRINGS: JSON.stringify(STRINGS),
  },
  format: "esm",
  target: "es2022",
  sourcemap: dev,
});

if (dev) {
  await ctx.watch();
} else {
  await ctx.rebuild();
  process.exit(0);
}
