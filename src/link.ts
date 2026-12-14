// Approval half of the pairing flow: an agent shows a code and polls, a person
// lands here, clears Turnstile, and approves. The agent never sees a credential
// it did not earn, and the human check stays in a real browser.

import { track } from "./analytics";
import { t } from "./t";

declare global {
  interface Window {
    turnstile?: {
      render(
        el: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          execution?: "render" | "execute";
          appearance?: "always" | "execute" | "interaction-only";
          callback: (token: string) => void;
          "error-callback"?: () => void;
          "expired-callback"?: () => void;
        },
      ): string;
      execute(container: HTMLElement | string): void;
      reset(widgetId: string): void;
    };
  }
}

const TURNSTILE_ACTION = "build-with-claude";

const el = <T extends HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

const setup = () => {
  const approve = el<HTMLButtonElement>("link-approve");
  if (!approve) {
    return;
  }
  const status = el("link-status");
  const code = new URL(window.location.href).searchParams.get("c") ?? "";

  el("link-code").textContent = code || "—";
  if (!code) {
    status.textContent = t("link.missing_code");
    approve.disabled = true;
    return;
  }

  let widgetId: string | null = null;

  const fail = (message: string) => {
    status.textContent = message;
    approve.disabled = false;
    if (widgetId && window.turnstile) {
      window.turnstile.reset(widgetId);
    }
  };

  const send = async (turnstileToken: string) => {
    try {
      const response = await fetch(
        `${API_URL}/previews/self-serve/pair/approve`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, turnstileToken }),
        },
      );
      if (response.ok) {
        const { name } = (await response.json()) as { name: string };
        status.textContent = t("link.approved", { name });
        approve.hidden = true;
        return;
      }
      fail(
        response.status === 404
          ? t("link.expired")
          : response.status === 409
            ? t("link.already_approved")
            : response.status === 429
              ? t("link.too_many")
              : t("common.failed"),
      );
    } catch {
      fail(t("common.unreachable"));
    }
  };

  if (window.turnstile) {
    widgetId = window.turnstile.render(el("link-turnstile"), {
      sitekey: TURNSTILE_SITE_KEY,
      action: TURNSTILE_ACTION,
      execution: "execute",
      appearance: "interaction-only",
      callback: (token) => void send(token),
      "error-callback": () => fail(t("common.challenge_failed")),
      "expired-callback": () => fail(t("common.challenge_expired")),
    });
  }

  approve.addEventListener("click", () => {
    if (!widgetId || !window.turnstile) {
      fail(t("common.challenge_unloaded"));
      return;
    }
    status.textContent = "";
    approve.disabled = true;
    track("link-approve");
    window.turnstile.execute(el("link-turnstile"));
  });
};

(
  window as unknown as { onloadTurnstileCallback?: () => void }
).onloadTurnstileCallback = setup;
if (window.turnstile) {
  setup();
}

export {};
