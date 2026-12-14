// Definitions from the esbuild config. These must be defined at build time, as
// they will be baked into the app.

declare const DEV: boolean;
/** Origin of the editor: the template gallery, templates.json and thumbnails. */
declare const EDITOR_URL: string;
declare const API_URL: string;
declare const TURNSTILE_SITE_KEY: string;
/** URL of the comments carrier (carriers/comments), usually site-relative. */
declare const COMMENTS_URL: string;
/** URL of the office hours carrier (carriers/office-hours), usually site-relative. */
declare const OFFICE_HOURS_URL: string;
/** The js table of objects/t.toml: the English strings scripts show (src/t.ts). */
declare const STRINGS: unknown;
