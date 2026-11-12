#!/usr/bin/env bash
# Runs the WeCycle suite in Bitbucket Pipelines and feeds the shared reporting scripts unchanged:
#   tests -> npm run summary (scripts/make-summary.ts) -> scripts/upload-to-profihost.sh
#
# Bitbucket has no GITHUB_* variables, so this script maps BITBUCKET_* to the names the shared
# scripts read, and decodes the base64 Profihost key/known_hosts (Bitbucket variables are one line).
#
# Env: QA_TRIGGER (pull_request | schedule | manual), optional GREP. Everything else: repository variables.
# Exit code: the test result. Uploads never fail the step (same rule as before: warning only).
set -uo pipefail

export CI=true PROJECT=wecycle HOME=/root
GREP="${GREP:-}"
QA_TRIGGER="${QA_TRIGGER:-manual}"

# ---- configuration check (values are never printed)
[ -n "${BASE_URL:-}" ] || { echo "ERROR: repository variable BASE_URL is not set"; exit 1; }
[ -n "${NEW_ACCOUNT_PASSWORD:-}" ] || { echo "ERROR: repository variable NEW_ACCOUNT_PASSWORD is not set"; exit 1; }

# ---- run metadata for make-summary.ts (it reads the GitHub names)
export GITHUB_REF_NAME="${BITBUCKET_BRANCH:-${BITBUCKET_TAG:-}}"
export GITHUB_SHA="${BITBUCKET_COMMIT:-}"
export GITHUB_EVENT_NAME="$QA_TRIGGER"
if [ -n "${BITBUCKET_BUILD_NUMBER:-}" ]; then
  export RUN_LINK="https://bitbucket.org/${BITBUCKET_REPO_FULL_NAME}/pipelines/results/${BITBUCKET_BUILD_NUMBER}"
fi
export RUN_GREP="$GREP"

# ---- tests
npm ci --no-audit --no-fund || { echo "ERROR: npm ci failed"; exit 1; }
echo "Running wecycle (staging), trigger $QA_TRIGGER${GREP:+, only tests matching '$GREP'}"
npx playwright test ${GREP:+--grep "$GREP"}
TEST_EXIT=$?

# ---- central QA summary (shared script, unchanged)
PROJECT=wecycle ENVIRONMENT=staging OWNER="Erjon Januzaj" npm run summary || echo "WARNING: QA summary could not be built"

# ---- upload: full, unfiltered runs only (not pull requests, not GREP runs)
if [ "$QA_TRIGGER" != pull_request ] && [ -z "$GREP" ]; then
  if [ -n "${PROFIHOST_HOST:-}" ]; then
    [ -n "${PROFIHOST_SSH_KEY_B64:-}" ] && PROFIHOST_SSH_KEY="$(printf '%s' "$PROFIHOST_SSH_KEY_B64" | base64 -d)" && export PROFIHOST_SSH_KEY
    [ -n "${PROFIHOST_KNOWN_HOSTS_B64:-}" ] && PROFIHOST_KNOWN_HOSTS="$(printf '%s' "$PROFIHOST_KNOWN_HOSTS_B64" | base64 -d)" && export PROFIHOST_KNOWN_HOSTS
    if ! command -v sftp >/dev/null; then   # the Playwright image may not ship the OpenSSH client
      (apt-get update -qq && apt-get install -y -qq --no-install-recommends openssh-client >/dev/null) \
        || echo "WARNING: could not install openssh-client"
    fi
  fi
  bash scripts/upload-to-profihost.sh || echo "WARNING: Profihost upload failed (see the line above); the test result is unaffected"
else
  echo "Upload skipped: pull request and filtered (GREP) runs are not uploaded"
fi

exit $TEST_EXIT
