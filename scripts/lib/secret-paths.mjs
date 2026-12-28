// Paths that carry a secret in one segment, such as a share token (#1823). The registry lists them per app as
// `service.secretPaths` (`/api/share/:token`); the app's nginx and the host proxy write the segment as `[token]`
// in their access logs. The API does the same with `createRequestLog` (templates/app/backend/src/standard/http.ts).

const PATTERN = /^((?:\/[A-Za-z0-9_-]+)*\/):([A-Za-z]+)((?:\/[A-Za-z0-9_-]+)*)$/;

export const SECRET_LOG_FORMAT = 'secret_paths';

function parts(pattern) {
  const match = PATTERN.exec(pattern);
  if (!match) throw new Error(`service.secretPaths: "${pattern}" is not a path with one :name segment`);
  return { prefix: match[1], name: match[2] };
}

/**
 * The http-level maps and log format for these patterns, or '' for none. The format has the same fields as nginx's `main`
 * format, so what reads the logs keeps working. The Referer is masked too: a page sends its own address with its requests.
 */
export function secretLogMaps(patterns) {
  if (!patterns?.length) return '';
  const map = (source, target, head, tag) => {
    const lines = patterns.map((pattern, i) => {
      const { prefix, name } = parts(pattern);
      return `  ~*^(?<${tag}_pre${i}>${head}${prefix})[^/?#]+(?<${tag}_post${i}>.*)$ "\${${tag}_pre${i}}[${name}]\${${tag}_post${i}}";`;
    });
    return `map ${source} ${target} {\n${lines.join('\n')}\n  default ${source};\n}\n`;
  };
  return `# The secret segment of these paths is not written to the access log (service.secretPaths).
${map('$request_uri', '$masked_uri', '', 'uri')}${map('$http_referer', '$masked_referer', '[a-z]+://[^/]+', 'ref')}log_format ${SECRET_LOG_FORMAT} '$remote_addr - $remote_user [$time_local] "$request_method $masked_uri $server_protocol" '
  '$status $body_bytes_sent "$masked_referer" "$http_user_agent" "$http_x_forwarded_for"';
`;
}

/** The directive that makes one server use the masked format. */
export const SECRET_ACCESS_LOG = `access_log /var/log/nginx/access.log ${SECRET_LOG_FORMAT};`;
