# Contributing

How to work on this repository. This file is the single source of truth: tool-specific files such as `CLAUDE.md` only point here.

The steps, in order: issue, plan, branch and work tree, implementation, tests, pull request. The work ends when the pull request does not have any open review findings.

## Issues

Work almost always starts from an issue. Issue bodies follow `.github/ISSUE_TEMPLATE.md`. The owner may rarely skip the issue and describe the task in the session chat instead.

## Plans

- A handover plan is written before implementation, in its own session, and saved in `docs/plan/`. Its content is free-form.
- A fresh session then implements the plan, and updates the plan with implementation status and any deviation.
- Plans are local only. They can hold sensitive details, so never commit them, and never link or quote them in issues or pull requests.

## Branches and work trees

- One branch and one work tree per issue, unless told otherwise. Closely related issues may share a branch.
- Start the branch from the latest `origin/main`.
- Branch names are free.

## Tests

`npm run test:e2e` must pass before a pull request is created, unless told otherwise. Setup and troubleshooting: `docs/testing.md`.

## Pull requests

- Pull request bodies follow `.github/pull_request_template.md`. The first line is `Closes #…`, so merging closes the issue.
- Fill in the sections, drop the HTML comment hints and the optional sections left empty. `gh` ignores the templates when `--body` or `--body-file` is passed, so follow them by hand. The same goes for issues.

## Merge and deploy

The owner merges and deploys, never the AI. The AI may say which deploy steps will be needed after the merge, by pointing to "How to update the page" in `docs/usage.md` instead of repeating the steps.
