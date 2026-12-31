#!/usr/bin/env bash
# Saves the new file in predictions/ on main, and then has the page updated.
set -euo pipefail

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add predictions
git commit -m "Lock the prediction for $(git diff --cached --name-only | sed 's#predictions/##; s#\.json##; s#/# round #')"

for attempt in 1 2 3; do
  if git push origin HEAD:main; then break; fi
  if ((attempt == 3)); then exit 1; fi
  git pull --rebase origin main # Something else was saved on main in the meantime.
done

# A push made by a workflow does not start other workflows by itself.
gh workflow run page.yml --ref main
