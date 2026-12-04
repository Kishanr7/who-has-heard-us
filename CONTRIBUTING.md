# How changes land

1. **Features** go through a pull request. Branch from `main`, named by type and version: `feat/v0.2.0-short-name`.
2. **Tiny corrections** (a typo, a wording fix, a one-line bug fix) may be committed straight to `main` as a patch.
3. Commits follow Conventional Commits, one logical change each: `feat(sky): …`, `fix(data): …`, `docs: …`, `test: …`. The body says why.
4. Every release adds a section to `CHANGELOG.md` (Keep a Changelog, SemVer: a new view, layer or event = minor; a fix = patch) and bumps `VERSION`.
5. A PR is titled `vX.Y.Z: what changed`; its body says what and why, then a `Tests:` line.
6. Before merging: `node tests/astro.test.mjs`, the distance validation, and a look at the site in a browser at desktop and phone size.
7. Merge with a merge commit, subject `Merge vX.Y.Z: what changed (#N)`, keep the branch, tag `vX.Y.Z` on the merge commit and publish a GitHub release whose notes are the changelog section.

## Accuracy rules

- Every number shown must come from a catalogue or a cited source, with its uncertainty where one exists.
- Never invent precision: unknown distances say so; estimates are rounded and labelled.
- Event facts list their sources in `web/data/events.json`. Hand-checked distances live in `pipeline/curated_distances.json`, each with a source.
- Downloaded catalogues stay out of git (`sources/`); the scripts that fetch and build them are committed.

## What is a release

- **Change**: any feature, fix or tweak. It goes through a pull request, is noted under "Unreleased" in `CHANGELOG.md`, and is merged. No tag, no GitHub release, no version bump. The branch is deleted after merging (GitHub does this automatically).
- **Release**: a tagged version (with a dated CHANGELOG section and a GitHub release) cut only after a major, user-visible step, for example a new view, a new data source, or a rebuilt renderer; roughly weekly at most. Minor number up for features, patch only for a fix to a released version.
