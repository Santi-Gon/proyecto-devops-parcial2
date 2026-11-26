#!/usr/bin/env bash
# Report a CI/CD event to OpenObserve (stream: cicd_pipeline).
# Uses curl + node (both preinstalled on GitHub runners) and never fails the job:
# we only log the HTTP status code returned by OpenObserve.
#
# Required env:
#   OPENOBSERVE_URL  base host URL, e.g. http://<ec2-host>:5080 (no path).
#                    The full endpoint becomes:
#                    ${OPENOBSERVE_URL}/api/default/cicd_pipeline/_json
#   OPENOBSERVE_AUTH optional auth header value. Accepted forms:
#                    - "Basic <base64>" (used verbatim)
#                    - "<base64>" (normalized to "Basic <base64>")
#                    If empty, no Authorization header is sent.
#   EVENT_TYPE       test_result | deploy_result | ...
#   STATUS           success | failure | cancelled
#   COMMIT, BRANCH, ACTOR, SUMMARY, TIMESTAMP (optional; timestamp defaults to now)
set -uo pipefail

OPENOBSERVE_URL="${OPENOBSERVE_URL:-}"
if [ -z "$OPENOBSERVE_URL" ]; then
  echo "OPENOBSERVE_URL is empty; skipping OpenObserve report."
  exit 0
fi

# Normalize OPENOBSERVE_AUTH: accept "Basic <base64>" verbatim, or a raw base64
# string that we prefix with "Basic ". Empty input -> no Authorization header.
OPENOBSERVE_AUTH="${OPENOBSERVE_AUTH:-}"
AUTH_ARGS=()
if [ -n "$OPENOBSERVE_AUTH" ]; then
  case "$OPENOBSERVE_AUTH" in
    [Bb][Aa][Ss][Ii][Cc]" "*) AUTH_VALUE="$OPENOBSERVE_AUTH" ;;
    *) AUTH_VALUE="Basic $OPENOBSERVE_AUTH" ;;
  esac
  AUTH_ARGS=(-H "Authorization: ${AUTH_VALUE}")
fi

EVENT_TYPE="${EVENT_TYPE:-cicd_event}"
STATUS="${STATUS:-unknown}"
COMMIT="${COMMIT:-unknown}"
BRANCH="${BRANCH:-unknown}"
ACTOR="${ACTOR:-unknown}"
TIMESTAMP="${TIMESTAMP:-$(date -u +%Y-%m-%dT%H:%M:%SZ)}"
SUMMARY="${SUMMARY:-event=${EVENT_TYPE}}"

PAYLOAD="$(
  EVENT_TYPE="$EVENT_TYPE" STATUS="$STATUS" COMMIT="$COMMIT" \
  BRANCH="$BRANCH" ACTOR="$ACTOR" TIMESTAMP="$TIMESTAMP" SUMMARY="$SUMMARY" \
  node -e '
    process.stdout.write(JSON.stringify({
      event_type: process.env.EVENT_TYPE,
      status: process.env.STATUS,
      commit: process.env.COMMIT,
      branch: process.env.BRANCH,
      actor: process.env.ACTOR,
      timestamp: process.env.TIMESTAMP,
      summary: process.env.SUMMARY,
    }));
  '
)"

HTTP_CODE="$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST "${OPENOBSERVE_URL}/api/default/cicd_pipeline/_json" \
  -H "Content-Type: application/json" \
  "${AUTH_ARGS[@]}" \
  --data-binary "${PAYLOAD}")"

echo "OpenObserve report -> event_type=${EVENT_TYPE} status=${STATUS} http=${HTTP_CODE}"
