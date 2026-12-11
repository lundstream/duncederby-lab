/**
 * Keeps the server's address and the admin token out of anything the browser scripts print or
 * write. Browser messages quote the page's URL, and the day override puts the token in its query.
 */

/** Returns a function that removes the token, the address and every query string from a text. */
export function redactor(base, token) {
  const { origin, host } = new URL(base)
  return (text) =>
    String(text ?? '')
      .split(token)
      .join('<token>')
      .split(origin)
      .join('<site>')
      .split(host)
      .join('<site>')
      .replace(/\?[^\s#)'"]*/g, '?<query>')
}

/**
 * A browser warning about the site being served over plain HTTP from an address that is not
 * localhost (the header is then ignored). It is about the origin, not the page, so the checks for
 * console errors leave it out; HTTPS is outside this work (docs/verification.md).
 */
export const HTTP_ORIGIN_WARNING = /Cross-Origin-Opener-Policy header has been ignored/

export const pageErrors = (page) => page.errors.filter((e) => !HTTP_ORIGIN_WARNING.test(e))
