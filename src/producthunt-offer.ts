/**
 * The Product Hunt page's discount details, and the two ways to them.
 *
 * The welcome badge at the top opens them in a dialog. The dialog closes
 * itself on Escape and on its close button (a method="dialog" form); a click
 * on the backdrop, which is the dialog element itself outside its card,
 * closes it too. However it closes, focus goes back to the badge.
 *
 * Once the badge scrolls out of view, a small copy of it docks in the corner
 * and opens the details in a card above it. It stays docked until the badge
 * is back on screen. Out of the way, the dock is inert as well as invisible, so a keyboard never
 * tabs onto a button no one can see.
 */

const badge = document.querySelector<HTMLButtonElement>("[data-hero-badge]");
const dialog = document.querySelector<HTMLDialogElement>(
  "[data-ph-offer-dialog]",
);

if (badge && dialog) {
  badge.addEventListener("click", () => dialog.showModal());
  // The dialog hands focus back to whatever had it, which after a click in
  // Safari is the page rather than the badge.
  dialog.addEventListener("close", () => badge.focus());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });
}

const dock = document.querySelector<HTMLElement>("[data-ph-dock]");
const toggle = dock?.querySelector<HTMLButtonElement>("[data-ph-dock-toggle]");
const panel = dock?.querySelector<HTMLElement>("[data-ph-dock-panel]");
const close = dock?.querySelector<HTMLButtonElement>("[data-ph-dock-close]");

if (dock && toggle && panel && close) {
  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    dock.classList.toggle("is-open", open);
  };

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => {
    setOpen(false);
    toggle.focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Docked while the badge is above the screen.
  const update = (docked: boolean) => {
    dock.classList.toggle("is-docked", docked);
    dock.inert = !docked;
    if (!docked) {
      setOpen(false);
    }
  };

  const heroBadge = document.querySelector(".hero-badge");
  if (heroBadge) {
    new IntersectionObserver(([entry]) => {
      update(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(heroBadge);
  } else {
    update(true);
  }

  dock.hidden = false;
}
