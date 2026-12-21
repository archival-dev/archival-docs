/**
 * Carry an affiliate link's ?via=<slug> to the editor, which remembers it and
 * credits the affiliate when the visitor first pays for a site.
 *
 * Kept in sessionStorage so the pages a visitor reads first still carry it;
 * the editor keeps it from there. A newer ?via= replaces it. The slug format is
 * the editor's AFFILIATE_SLUG, and a value it would refuse is never passed on.
 *
 * Links are rewritten as they are used, as in src/ad-click.ts.
 */

const PARAM = "via";
const STORED_KEY = "affiliate-via";
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const EDITOR_ORIGINS = new Set([
  new URL(EDITOR_URL).origin,
  "https://editor.archival.dev",
]);

const validSlug = (value: string | null): string | null => {
  const slug = value?.toLowerCase() ?? "";
  return slug.length <= 200 && SLUG.test(slug) ? slug : null;
};

const storedSlug = (): string | null => {
  try {
    return validSlug(sessionStorage.getItem(STORED_KEY));
  } catch {
    return null;
  }
};

const landingSlug = validSlug(
  new URLSearchParams(window.location.search).get(PARAM),
);
if (landingSlug) {
  try {
    sessionStorage.setItem(STORED_KEY, landingSlug);
  } catch {
    // Storage blocked: links on this page load still carry it.
  }
}
const slug = landingSlug ?? storedSlug();

const decorate = (event: Event) => {
  if (!slug || !(event.target instanceof Element)) {
    return;
  }
  const link = event.target.closest("a[href]");
  if (!(link instanceof HTMLAnchorElement)) {
    return;
  }
  const url = new URL(link.href);
  if (!EDITOR_ORIGINS.has(url.origin)) {
    return;
  }
  url.searchParams.set(PARAM, slug);
  link.href = url.toString();
};

if (slug) {
  for (const type of ["pointerdown", "auxclick", "click", "contextmenu"]) {
    document.addEventListener(type, decorate, { capture: true });
  }
}
