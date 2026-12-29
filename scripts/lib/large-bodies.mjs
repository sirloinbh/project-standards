// The few paths that take a much larger body than the rest of /api/, such as a backup restore (#1821). The registry
// lists them per app as `service.largeBodies` ([{ path, mb }]); the app's nginx and the host proxy each get one
// `location = <path>` for them, so every other /api/ route keeps the small limit.

/** What the web servers allow is 1 MB more than the API's own limit, so the API answers with its own JSON 413. */
export const LARGE_BODY_MARGIN_MB = 1;

/**
 * The nginx locations for these paths, or '' for none. `directives` are the lines of the server's own `/api/` location
 * without the body limit, because a location inherits nothing from another one.
 *
 * The body is passed on as it arrives. By default nginx first stores the whole body (in memory here: the temp folder of
 * both containers is a tmpfs) and only then asks the API, so a caller without a sign-in could fill it. Without the
 * buffering the API sees the headers at once and answers 401. HTTP/1.1 is needed for a body without a length.
 */
export const largeBodyLocations = (largeBodies, directives) =>
  (largeBodies ?? [])
    .map(
      ({ path, mb }) => `
  # A large body, for this path only (service.largeBodies): passed on as it arrives, so the API checks the sign-in first.
  location = ${path} {
    client_max_body_size ${mb + LARGE_BODY_MARGIN_MB}m;
    proxy_request_buffering off;
    proxy_http_version 1.1;
${directives}
  }`,
    )
    .join('');
