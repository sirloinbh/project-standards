// The admin host IP allow list (#1614, ADR-0033 section 5). nginx answers 404 to every address that is not in
// /etc/nginx/allow/admin-*.conf, and that directory is empty until admin-allow.sh has read the list from SSM:
// no list means nobody. This module renders admin-allow.sh; proxy.mjs renders the nginx side.

export const ADMIN_SERVICE = 'shared-security';
export const ADMIN_ALLOW_PARAM = '/sirloinbh/shared-security/admin-allowed-ips';
export const ALLOW_CONF = 'admin-allowed.conf';

/** The script that turns the SSM list into nginx's `geo` lines. `sharedEnv` and `header` come from proxy.mjs. */
export function adminAllowScript({ sharedEnv, header }) {
  return `#!/usr/bin/env bash
${header}
# Admin host allow list (#1614). Usage (as root, in the proxy directory):
#   admin-allow.sh refresh   read ${ADMIN_ALLOW_PARAM} from SSM, write nginx/allow/${ALLOW_CONF}, reload nginx when it changed
#   admin-allow.sh show      print the addresses nginx uses now
# The SSM value is a comma, space or line separated list of IPv4 or IPv6 addresses or CIDR ranges. It is checked entry by
# entry; one bad entry stops the refresh and keeps the old file. An empty list is written as an empty file: nobody may
# open the admin host (every address gets 404). A failed SSM read keeps the old file too. Keys come from ${sharedEnv}
# (SECRETS_AWS_*, like public-check.sh); nothing here prints a value other than the addresses.
set -uo pipefail

dir=$(cd "$(dirname "$0")" && pwd)
shared_env=\${STANDARDS_ENV_FILE:-${sharedEnv}}
param=${ADMIN_ALLOW_PARAM}
conf=$dir/nginx/allow/${ALLOW_CONF}

read_key() {
  [ -r "$shared_env" ] && sed -n "s/^$1=//p" "$shared_env" | tail -n 1 | tr -d "\\"'\\r"
}

# Prints the parameter value, or fails. Signed with curl's SigV4; the key pair goes in on standard input.
ssm_value() {
  local id secret region response
  id=$(read_key SECRETS_AWS_ACCESS_KEY_ID || true)
  secret=$(read_key SECRETS_AWS_SECRET_ACCESS_KEY || true)
  region=$(read_key SECRETS_AWS_REGION || true)
  region=\${region:-ap-northeast-2}
  [ -n "$id" ] && [ -n "$secret" ] || return 1
  response=$(printf 'user = "%s:%s"\\n' "$id" "$secret" |
    curl -fsS -m 10 -K - --aws-sigv4 "aws:amz:$region:ssm" -H 'Content-Type: application/x-amz-json-1.1' -H 'X-Amz-Target: AmazonSSM.GetParameter' \\
      --data "{\\"Name\\":\\"$param\\",\\"WithDecryption\\":true}" "https://ssm.$region.amazonaws.com/" 2> /dev/null) || return 1
  printf '%s' "$response" | sed -n 's/.*"Value": *"\\([^"]*\\)".*/\\1/p'
}

# valid_entry <text>: an IPv4 or IPv6 address, with an optional /prefix. Nothing that nginx could read as something else.
valid_entry() {
  local e=$1 prefix=
  [[ $e == */* ]] && { prefix=\${e#*/}; e=\${e%%/*}; [[ $prefix =~ ^[0-9]{1,3}$ ]] || return 1; }
  if [[ $e =~ ^([0-9]{1,3})\\.([0-9]{1,3})\\.([0-9]{1,3})\\.([0-9]{1,3})$ ]]; then
    local o
    for o in "\${BASH_REMATCH[@]:1}"; do [ "$((10#$o))" -le 255 ] || return 1; done
    [ -z "$prefix" ] || [ "$((10#$prefix))" -le 32 ] || return 1
    return 0
  fi
  if [[ $e =~ ^[0-9a-fA-F:]+$ ]] && [[ $e == *:* ]] && [[ $e != *:::* ]]; then
    [ -z "$prefix" ] || [ "$((10#$prefix))" -le 128 ] || return 1
    return 0
  fi
  return 1
}

# parse_list <value>: prints one "<entry> 1;" line per entry, or fails on the first bad entry (named on standard error).
parse_list() {
  local entry
  for entry in $(printf '%s' "$1" | tr ',;' '  '); do
    valid_entry "$entry" || { echo "admin-allow: not an address: $entry" >&2; return 1; }
    printf '%s 1;\\n' "$entry"
  done
}

reload() {
  (cd "$dir" && docker compose exec -T nginx nginx -t && docker compose exec -T nginx nginx -s reload)
}

refresh() {
  local value lines tmp
  value=$(ssm_value) || { echo "admin-allow: could not read $param; keeping the current list" >&2; return 1; }
  lines=$(parse_list "$value") || return 1
  [ -n "$lines" ] || echo "admin-allow: the list is empty, so nobody can open the admin host" >&2
  mkdir -p "$(dirname "$conf")"
  tmp=$(mktemp "$conf.XXXXXX")
  { echo "# Written by admin-allow.sh from SSM $param. Do not edit."; [ -z "$lines" ] || printf '%s\\n' "$lines"; } > "$tmp"
  chmod 644 "$tmp"
  if [ -f "$conf" ] && cmp -s "$tmp" "$conf"; then rm -f "$tmp"; echo "admin-allow: unchanged"; return 0; fi
  mv "$tmp" "$conf"
  reload && echo "admin-allow: updated, $(printf '%s' "$lines" | grep -c . || true) address(es)"
}

main() {
  case "\${1:-}" in
    refresh) refresh ;;
    show) [ -f "$conf" ] && grep -v '^#' "$conf" || echo "(no list: nobody may open the admin host)" ;;
    *) echo "usage: admin-allow.sh refresh|show" >&2; exit 2 ;;
  esac
}

# Sourced by the tests; run directly in production.
if [ "\${BASH_SOURCE[0]}" = "$0" ]; then main "$@"; fi
`;
}
