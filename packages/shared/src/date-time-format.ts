const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * Same as `new Intl.DateTimeFormat(locale, options)`, but reuses the formatter.
 * Each new one takes memory outside the JavaScript heap, which Node does not see and so
 * frees very late: one per table row added hundreds of MB to the API. Formatters never
 * change, so sharing them is safe. Only for fixed options, not for free user input.
 */
export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options);
    formatters.set(key, formatter);
  }
  return formatter;
}
