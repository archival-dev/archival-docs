// The words scripts show, from the js table of objects/t.toml. The bundle
// carries the English ones (STRINGS, from build.mjs); a page in another
// language sets window.ARCHIVAL_STRINGS, which scripts/i18n.mjs writes into it.

type Strings = { [key: string]: string | Strings };

declare global {
  interface Window {
    ARCHIVAL_STRINGS?: Strings;
  }
}

const find = (table: Strings | undefined, key: string) => {
  let value: string | Strings | undefined = table;
  for (const part of key.split(".")) {
    if (typeof value !== "object") return undefined;
    value = value[part];
  }
  return typeof value === "string" ? value : undefined;
};

const lookup = (key: string) =>
  find(window.ARCHIVAL_STRINGS, key) ?? find(STRINGS as Strings, key);

/**
 * The reader's own variant of the page's language when they have one, such as
 * en-GB on an English page, and otherwise the page's language. Dates and
 * numbers are written in it, so they match the words around them.
 */
export const pageLocale = (() => {
  const page = document.documentElement.lang || "en";
  const base = (tag: string) => tag.toLowerCase().split("-")[0];
  const supported = (tag: string) => {
    try {
      return Intl.DateTimeFormat.supportedLocalesOf(tag).length > 0;
    } catch {
      return false;
    }
  };
  const own = (navigator.languages ?? [navigator.language]).find(
    (tag) => base(tag) === base(page),
  );
  return own ?? (supported(page) ? page : "en");
})();

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values
      ? typeof values[name] === "number"
        ? (values[name] as number).toLocaleString(pageLocale)
        : String(values[name])
      : whole,
  );

/** The string at a dotted key, with each {name} filled from values. */
export const t = (key: string, values: Record<string, string | number> = {}) =>
  fill(lookup(key) ?? key, values);

const plurals = new Intl.PluralRules(pageLocale);

/**
 * The form of a string for a count: key.one, key.other and whichever other
 * plural categories the language has, with {count} filled in.
 */
export const plural = (key: string, n: number) =>
  fill(lookup(`${key}.${plurals.select(n)}`) ?? lookup(`${key}.other`) ?? key, {
    count: n,
  });

export const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
