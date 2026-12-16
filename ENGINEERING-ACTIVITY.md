# Engineering Activity dashboard

The profile README references a self-contained SVG. Its data is refreshed daily by the Engineering Activity workflow, or manually with **Run workflow** after the workflow is on main. The committed graphic was generated from the successfully validated two-token collection; it contains aggregate metrics only.

## Configure authenticated collection

1. Keep an expiring fine-grained PAT for repository access. Select the repositories you are authorized to aggregate and grant **read-only** Metadata, Contents, Issues, and Pull requests. Save it as `PROFILE_METRICS_TOKEN`.
2. Create an expiring classic PAT with only the **read:user** scope. Save it as `PROFILE_CONTRIBUTIONS_TOKEN`. This credential is used only for the contribution-calendar query. Do not grant the broad `repo` scope.
3. Store both secrets in this repository's Settings → Secrets and variables → Actions; never paste them into source, workflow logs or a chat.
4. Run the workflow manually on main. Inspect the rendered README and compare aggregate metrics with GitHub. If collection fails, the existing SVG remains unchanged. No credential is required for tests.

The fine-grained token alone authenticated successfully but returned restricted contributions. A two-token validation produced a contribution calendar with zero reported restricted contributions and successfully collected the repository metrics. This verifies the chosen least-privilege approach for the tested credentials; coverage remains bounded by GitHub permissions and organization policies.

For local validation, inject both secrets securely as environment variables and run `node .github/scripts/update-engineering-activity.mjs`. This writes the aggregate SVG; inspect it before committing. Run `node --test tests/engineering-activity.test.mjs` for fixture-based tests.

## Scope and definitions

- Activity: a rolling 365 UTC calendar days, including today, from the authenticated user's accessible public and authorized private GitHub contributions. GitHub's contribution calendar provides the total; the separate metrics must not be summed to recreate it.
- Commits, opened issues, opened PRs, and reviews: GitHub contribution collection counts.
- Merged PRs: authored PRs merged during the reporting period, regardless of when opened.
- Discussions: authored discussions created during the reporting interval.
- Streaks: consecutive UTC activity days in the same interval, allowing an unfinished today when yesterday ended a streak.
- Languages: current byte distribution across accessible non-fork repositories owned by the account, including authorized private repositories; not a measure of skill and not restricted to the activity time window. The four largest languages and Other are shown. Go, TypeScript, Python and C# use stable colors when present.
- The technology logos are curated in the configuration, not inferred from language shares. Vendored Devicon SVGs retain their source colors; see assets/engineering-icons/LICENSE.

Both authenticated viewers must match the profile owner. A reported nonzero restricted contribution count, incomplete results, invalid calendar, missing token, or API error prevents publishing. GitHub may omit inaccessible activity without reporting it (for instance when private contribution visibility is disabled or organization access is restricted); a zero restricted count is not proof of organization-wide coverage. The SVG explicitly labels the scope as authorized accessible aggregates. Compare the first live run with the expected GitHub profile counts before approving integration.

The workflow only receives the two data tokens on the collection step, only runs privileged publication on main, and does not store raw API payloads or publish private repo names, identifiers, titles, commit messages or credentials. PR tests need no secrets. The built-in workflow token publishes only the generated SVG; the existing essay workflow and automation are unchanged.

## Sources

- [GitHub GraphQL user / contribution objects](https://docs.github.com/en/graphql/reference/users)
- [GitHub GraphQL repository language objects](https://docs.github.com/en/graphql/reference/repos)
- [GitHub Discussions](https://docs.github.com/en/graphql/reference/discussions)
- [GitHub search qualifiers](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests)
- [Personal access token limitations](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [Devicon](https://github.com/devicons/devicon)
