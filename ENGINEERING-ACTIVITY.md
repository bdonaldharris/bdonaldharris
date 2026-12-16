# Engineering Activity dashboard

The profile README references a self-contained SVG. Its data is refreshed daily by the Engineering Activity workflow, or manually with **Run workflow** after the workflow is on main. The initial graphic deliberately has no fabricated metrics.

## Configure authenticated collection

1. Create an expiring personal access token for the profile owner. Start with a fine-grained token, scoped to authorized repositories and the minimum read permissions necessary for metadata, contributions, pull requests, issues, discussions and language data. Organization permissions and SSO policies may restrict coverage. Fine-grained tokens are limited to one resource owner; a broader credential, if necessary, requires an explicit maintainer decision. Do not grant access to organization-private data unless its publication as an aggregate is authorized.
2. In this repository's Settings → Secrets and variables → Actions, create the repository secret `PROFILE_METRICS_TOKEN`. Never paste the token into source, workflow logs or a chat.
3. Run the workflow manually on main. Inspect the rendered README, then compare the aggregate metrics with GitHub. If collection fails, the existing SVG remains unchanged. No credential is required for tests.

For local validation, use your own secure credential injection and run `node .github/scripts/update-engineering-activity.mjs`. This writes the aggregate SVG; inspect it before committing. Run `node --test tests/engineering-activity.test.mjs` for fixture-based tests.

## Scope and definitions

- Activity: a rolling 365 UTC calendar days, including today, from the authenticated user's accessible public and authorized private GitHub contributions. GitHub's contribution calendar provides the total; the separate metrics must not be summed to recreate it.
- Commits, opened issues, opened PRs, and reviews: GitHub contribution collection counts.
- Merged PRs: authored PRs merged during the reporting period, regardless of when opened.
- Discussions: authored discussions created during the reporting interval.
- Streaks: consecutive UTC activity days in the same interval, allowing an unfinished today when yesterday ended a streak.
- Languages: current byte distribution across accessible non-fork repositories owned by the account, including authorized private repositories; not a measure of skill and not restricted to the activity time window. The four largest languages and Other are shown. Go, TypeScript, Python and C# use stable colors when present.
- The technology logos are curated in the configuration, not inferred from language shares. Vendored Devicon SVGs retain their source colors; see assets/engineering-icons/LICENSE.

The authenticated viewer must match the profile owner. A reported nonzero restricted contribution count, incomplete results, invalid calendar, missing token, or API error prevents publishing. GitHub may omit inaccessible activity without reporting it (for instance when private contribution visibility is disabled or organization access is restricted); a zero restricted count is not proof of organization-wide coverage. The SVG explicitly labels the scope as authorized accessible aggregates. Compare the first live run with the expected GitHub profile counts before approving integration.

The workflow only receives the data token on the collection step, only runs privileged publication on main, and does not store raw API payloads or publish private repo names, identifiers, titles, commit messages or credentials. PR tests need no secrets. The built-in workflow token publishes only the generated SVG; the existing essay workflow and automation are unchanged.

## Sources

- [GitHub GraphQL user / contribution objects](https://docs.github.com/en/graphql/reference/users)
- [GitHub GraphQL repository language objects](https://docs.github.com/en/graphql/reference/repos)
- [GitHub Discussions](https://docs.github.com/en/graphql/reference/discussions)
- [GitHub search qualifiers](https://docs.github.com/en/search-github/searching-on-github/searching-issues-and-pull-requests)
- [Personal access token limitations](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)
- [Devicon](https://github.com/devicons/devicon)
