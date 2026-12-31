#!/usr/bin/env bash
# Runs podium.predict with what was typed in the form, and shows the answer on the page of the run.
set -euo pipefail

arguments=()
add() { # add <option> <what was typed>: names can be separated by spaces, commas or new lines
  local names
  read -r -d '' -a names <<<"${2//,/ }" || true
  if ((${#names[@]})); then arguments+=("$1" "${names[@]}"); fi
}
add --grid "${GRID:-}"
add --pit-lane "${PIT_LANE:-}"
add --qualifying "${QUALIFYING:-}"
if [[ "${LOCK:-false}" == true ]]; then
  arguments+=(--lock)
  title="Locked prediction"
else
  title="Test only: nothing was saved"
fi

cd backend
uv sync --locked --quiet # First, so that the answer below holds no messages about installing.
status=0
answer=$(uv run --locked python -m podium.predict "${arguments[@]}" 2>&1) || status=$?
if ((status)); then title="This did not work, and nothing was saved"; fi
printf '%s\n' "$answer"
printf '## %s\n\n```text\n%s\n```\n' "$title" "$answer" >>"${GITHUB_STEP_SUMMARY:-/dev/null}"
exit "$status"
