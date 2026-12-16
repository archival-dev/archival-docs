# Locales

One folder per language the site is built in, besides English. English is the
site's own `objects/`; nothing in here is needed for it.

```
locales/
  es/
    locale.toml          name = "Español", dir = "ltr"
    objects/
      t.toml             the interface strings, over objects/t.toml
      home.toml          a content object, over objects/home.toml
      trade/portfolios.toml
```

Start one with `./scripts/i18n.mjs new es`, which writes every translatable
value in English for a translator to write over. A value that is deleted, or
left empty, is shown in English. Keep HTML tags, `{{ names }}` and `{names}`
as they are, and move them to wherever the sentence needs them. Product and
company names stay as they are.

`npm run build` builds each language to `dist/<code>/` from the same templates
(see `scripts/i18n.mjs`). Pages made from one object each, such as a docs page
or a case study, are built in a language once it has a file for that object.

`npm run build:pseudo` also builds `/en-xa/`, accented English in brackets,
for finding text that is not in a string yet and layouts that break when text
grows. It is never part of `npm run build`.
