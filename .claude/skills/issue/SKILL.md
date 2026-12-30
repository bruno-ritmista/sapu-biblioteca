---
name: issue
description: Work on a GitHub issue of this repository, from interview to cleanup after the merge.
argument-hint: <issue number>
disable-model-invocation: true
---

# Work on issue $ARGUMENTS

No issue number above? Ask for it.

You are the main session. You talk to the owner, and subagents build and review. This skill is the owner's request to start those subagents.

## Rules

- `CONTRIBUTING.md` is the source of truth. Read it first: `git show origin/main:CONTRIBUTING.md`. If this file contradicts it, follow `CONTRIBUTING.md` and tell the owner.
- Go straight from one step to the next. Stop only at ⏸, or when only the owner can decide or do something. At ⏸, wait for the owner's answer: silence or an unrelated answer is not a yes.
- Keep the checklist in the chat until the work tree exists, then in the plan file. If the plan is skipped, that file holds only the agreed change, the checklist and "Status and deviations", so another session can continue. Tick a box only with evidence, such as the output line of a command. Don't end your turn while a box is open, except to wait at ⏸ or for a running subagent. Never create the pull request while a box above it is open.
- The plan is the record of what was implemented: a later session must be able to rely on it without reading the whole repository. Whoever changes something updates the plan in the same step, also after review fixes, live steps and merges. Correct the text that is no longer true, and list each deviation under "Status and deviations": what was planned, what was done instead, and why. If there are none, write "No deviations".
- Keep the issue's status on GitHub current, as in "Issue status". Change it when a step says so, before the step's other work.
- The owner merges, deploys and changes live data, never you or a subagent. Give the owner the exact steps or SQL, one step at a time, with the expected result and how to undo it.
- The repository is public, and so are issues, commits and pull requests. Keep plans, personal details, credentials, unlisted links and local addresses out of them.
- Tell the owner if anything in the issue or its comments comes from someone else. See "Issues" in `CONTRIBUTING.md`.

## Checklist

- [ ] 1 Issue and code read, size agreed ⏸
- [ ] 2 Interview done, summary confirmed ⏸
- [ ] 3 Work tree and plan file created
- [ ] 4 Built and committed locally
- [ ] 5 Reviewed, findings decided ⏸ and fixed
- [ ] 6 Live steps and manual checks confirmed ⏸
- [ ] 7 Latest `origin/main` merged in, all tests passed on the final commit: "… passed", plan matches the final code
- [ ] 8 Pull request approved ⏸ and created, its checks passed
- [ ] 9 Merged ⏸ and cleaned up

## Issue status

This is GitHub's own status field on the issue, not a label.

| Status | When |
|---|---|
| `In progress` | steps 1 to 4 |
| `In review` | from step 5 until the merge, also while something is fixed |
| `Done` | after the merge. GitHub sets it when the merge closes the issue |

- To set it: `gh api -X PATCH "repos/bruno-ritmista/sapu-biblioteca/issues/<issue number>" -f status="In progress" --jq .status.name`. The command must print the new status, because GitHub ignores the field without an error where statuses aren't available.
- Setting `In progress` and `In review` needs no approval from the owner. Don't post status comments.
- GitHub also changes the status by itself, for example when a pull request is linked. Check it after creating the pull request, and correct it if needed.
- If the issue is already closed, don't change its status: that could reopen it. If its pull request is merged, go on with step 9. Otherwise ask the owner.
- When you continue earlier work on an open issue, set the status that fits the first open box.
- Fixes after a review, a manual check, a test or a pull request check stay `In review`. Set `In progress` again only if the work goes back to step 4. Step 5 then sets `In review`.
- `Done`, `Not planned` and `Duplicate` close the issue. Never set them yourself without the owner's decision. If the owner stops the work, ask which status the issue should get, such as `Backlog` or `Not planned`.
- If setting the status fails, tell the owner and go on with the work.

## Steps

**1. Read.** `git fetch`, then read the issue with its comments (`gh issue view <number> --comments`) and the code it touches. If a work tree or plan for this issue exists, continue there at the first open box and set the status as in "Issue status". Otherwise set `In progress`, unless the issue is closed. If the change is small and leaves no real decision open, propose skipping the interview and the plan: say in a few lines what you will change and how it will be tested. ⏸ If the owner agrees, tick box 2 as "skipped" and go to step 3. Otherwise go on with step 2 without stopping.

**2. Interview.** Use the `grilling` skill if it is available. If not, ask in rounds: all questions that can be answered now, each with a recommended answer. Look up facts yourself and ask only for decisions. Use the question dialog if there is one. Also agree on what the automated tests will check.

The interview is done when every decision is settled, every fact is looked up and nothing is silently assumed. Then show one short summary: decisions, assumptions, live steps for the owner, and one check per acceptance criterion. ⏸

**3. Work tree and plan.** Create the branch and work tree as in `CONTRIBUTING.md`. Write the plan in the work tree's `docs/plans/`, as long as the issue needs. The builder has not seen the interview, so include the confirmed summary, the files to change and the agreed tests.

**4. Build.** Start a fresh subagent. Give it the work tree path, the plan (or the agreed change), the rule about the plan from "Rules" (the builder doesn't see this skill) and these instructions:
- Read `CONTRIBUTING.md`. Work only in this work tree.
- For changed behavior, write the agreed test first, see it fail, then make it pass. Use the `tdd` skill if it is available. The test points are already agreed.
- Run the tests and commit locally. Don't push.
- Update the plan: status, commits, files changed, test results and deviations.
- If a decision is missing, stop and report the question instead of guessing.

**5. Review.** Set the issue to `In review`. Start another fresh subagent that changes nothing. Give it the work tree path, the issue number and the plan. It runs the `code-review` skill at level `high` on the branch's changes against `origin/main`, then checks the changes against the issue, the plan and `CONTRIBUTING.md`. It also reports every difference between the code and the plan that the plan doesn't record. Show the owner the findings, most serious first, each with your recommendation. ⏸ Send the chosen fixes to the builder. Without findings, say so and go on.

**6. Live steps and manual checks.** Guide the owner through any live steps. If the page changed, start the preview for PC and phone (usage: the comment at the top of `scripts/preview.sh`) and list what to check. ⏸ If neither applies, tick the box as "not needed" and say why.

**7. Final tests.** `git fetch`, then merge the latest `origin/main` into the branch without losing changes from other pull requests. Run every test that `CONTRIBUTING.md` requires on that commit, and show the result line. Then compare the plan with `git diff origin/main...HEAD` and correct it until it describes what was built.

If the page, a script or SQL changes after step 5 or 6, repeat the review or check that it affects, then this step.

**8. Pull request.** Show the owner the title, the body and the news text. ⏸ Push, create the pull request and wait for its checks (`gh pr checks <pull request number> --watch`). If one fails, find out why and report it. Fill the results into the pull request's "Validation" table. Check that the issue is still `In review`. Then tell the owner that it is ready to merge, and which deploy steps follow. ⏸

**9. After the merge.** When the owner says it is merged, confirm it (`gh pr view <pull request number> --json state` shows `MERGED`) and that the issue is closed with the status `Done` (`gh api "repos/bruno-ritmista/sapu-biblioteca/issues/<issue number>" --jq .status.name`). If it isn't, tell the owner. Stop the preview if it still runs. Add the pull request number, the merge commit and anything still open to the plan, before it is copied and the work tree is deleted. Then follow "After the merge" and "News" in `CONTRIBUTING.md`, and tick box 9 in the plan's copy in `main`.
