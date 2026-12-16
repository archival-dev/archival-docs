/** The promotion code a launch page names on its promo-code script tag, or "". */
export const pagePromotionCode = (): string =>
  document
    .querySelector<HTMLScriptElement>("script[data-code]")
    ?.dataset.code?.trim() ?? "";
