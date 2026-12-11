/**
 * Carry a launch page's Stripe promotion code to the editor, which applies it
 * when it finds ?code= on /new, on the dashboard or on a preview's claim page.
 *
 * The page names the code on this script's tag (data-code) and loads the
 * script only when there is one. Nothing is stored: the code covers links
 * followed from this page and no other, by design.
 *
 * Links are rewritten as they are used, like src/ad-click.ts does with click
 * ids, so links built or repointed after load (the template mosaic's tiles,
 * the browse and scratch links that other scripts aim at this build's editor)
 * are covered too. pointerdown runs ahead of a middle click or the context
 * menu's "open in new tab"; auxclick and contextmenu catch them without a
 * pointer, from a keyboard or a script.
 */

const code =
  document
    .querySelector<HTMLScriptElement>("script[data-code]")
    ?.dataset.code?.trim() ?? "";

const EDITOR_ORIGINS = new Set([
  new URL(EDITOR_URL).origin,
  "https://editor.archival.dev",
]);

const decorate = (event: Event) => {
  if (!(event.target instanceof Element)) {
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
  // set, not append: a link written with the code already keeps one copy.
  url.searchParams.set("code", code);
  link.href = url.toString();
};

if (code) {
  for (const type of ["pointerdown", "auxclick", "click", "contextmenu"]) {
    document.addEventListener(type, decorate, { capture: true });
  }
}
