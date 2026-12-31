# CI

GitHub Actions minutes are limited (free allowance used up, capped budget; owner decision 2026-10-11, task PL46). Every PR and push runs only the cheap checks. The heavy security scans run nightly and before launch.

## What runs when

| Trigger | Workflow | Jobs |
| --- | --- | --- |
| Pull request (code) | Build | `quality` (lint, typecheck, migrate, tests with the runner PostgreSQL, build, `npm audit`, manifest check), `e2e` (Playwright smoke and navigation tests against the fixture build and owner project with runner PostgreSQL, then perf-probe status and byte ceilings in fixture mode), `secret-scan` |
| Pull request touching `Dockerfile`, `scanner/Dockerfile`, `package.json`, `package-lock.json` or `deploy/` | Build | the above plus `docker-build` (both images, buildx with GHA cache, no push, no scan) |
| Pull request touching only `docs/*`, `docs/roadmap/**`, root `*.md` or `.github/ISSUE_TEMPLATE/**` | Build | `changes` and `secret-scan` run; `quality` and `e2e` are skipped and count as passed |
| Pull request touching `package.json` or `package-lock.json` | Security | `dependency-review` (only when `GHAS_ENABLED=true`) |
| Push to `main` | Build | `quality`, `secret-scan`, then `publish-images` (build once, push `sha-<7>` and `latest`; the web image shows its SHA in the footer and `/api/health`), then `deploy-gitops` (only when `INFRA_BUMP=true`) |
| Nightly 03:15 UTC, manual | Security | `trivy` on the published `latest` web and scanner images, no rebuild |
| Weekly Monday 03:23 UTC, manual | CodeQL | `analyze` (only when `GHAS_ENABLED=true`) |

Notes:
- The e2e job creates and migrates `investbuddy_e2e` for authentication and owner pages. Both servers use `DATA_MODE=fixture` for sample data; the visitor server has no database, while the owner server uses `E2E_DATABASE_URL`. Local owner runs require that URL.
- `docs/design` is not skipped because `src/i18n/status-copy.test.ts` reads `docs/design/status-slider.md`.
- The `main` ruleset requires a pull request with passing `quality`, `e2e`, `docker-build` and `secret-scan`. Every pull request starts Build so those checks always report; the `changes` job skips the heavy jobs on docs-only pull requests.
- Migration lint (`scripts/migration-lint.ts`) checks only the migration files a PR adds. It fails on a duplicate number, a bad name, DROP TABLE or COLUMN, TRUNCATE, ALTER COLUMN TYPE, `CREATE INDEX CONCURRENTLY` and `CREATE INDEX` without `IF NOT EXISTS`. Gaps and out-of-order numbers are allowed because lanes reserve number ranges.
- `npm run migration:lint -- --all` reports 47 old `index-if-not-exists` problems by design: those files predate the rule and CI lints only changed files.
- PR runs cancel earlier runs of the same PR (`cancel-in-progress`).
- A failed nightly scan is a red run of the Security workflow. It does not block `deploy-gitops`, which lives in Build.

## Cost reasoning

- Trivy and the image build were the longest jobs and ran on every PR and every main push. Now images are built once, on main, and PRs only build them when the inputs change.
- The scan reads the image already pushed to GHCR, so it costs scan time only, once a day.
- CodeQL runs weekly instead of on every PR and push.
- Docs-only PRs run only the `changes` job and `secret-scan`.
- Trade-off: a vulnerable base image or dependency can reach `main` and be deployed up to a day before the scan reports it. `npm audit --audit-level=high` still runs in `quality` on every PR.

## Local security scan (SEC1)

`scripts/security-scan.sh` runs Trivy on your machine, so nothing depends on GitHub minutes. Needs `trivy` and, for the image scans, `kubectl` with `~/.kube/khtz`. No Docker needed.

```sh
scripts/security-scan.sh                      # repo + deployed images
scripts/security-scan.sh --local-image TAG    # also scan a local build (Docker must be running)
scripts/security-scan.sh --skip-images        # repo only (no cluster access)
```

What it does:
1. `trivy fs`: dependency vulnerabilities (HIGH, CRITICAL, unfixed ignored), secrets, Dockerfile misconfig.
2. `trivy image --image-src remote` on the web image of `deploy/invest-buddy-web` and the scanner image of CronJob `invest-buddy-extract` in namespace `invest` (read-only `kubectl get`), same severity, `ignore-unfixed` and `skip-dirs` as `security.yml`.
3. Optional `--local-image`: scan a locally built tag from the Docker daemon.

Exit code is 1 on any finding or scan error, 0 when clean; a summary lists each scan.

When to run:
- Before opening a PR that touches `package.json`, `package-lock.json`, `Dockerfile` or `scanner/Dockerfile`. The local run replaces the CI scan on PRs.
- Before launch, as part of the launch gate below.

## Run the full security scan manually

1. Actions, Security, Run workflow. Leave `image_tag` as `latest` or enter `sha-<7>`.
2. Actions, CodeQL, Run workflow (needs `GHAS_ENABLED=true`).
3. Read the job logs. A red `trivy` job lists HIGH and CRITICAL findings that have a fix.

## Launch gate checklist

- [ ] `main` is the commit that will be launched and its Build run is green.
- [ ] `scripts/security-scan.sh` clean, or Security workflow run manually on that image: no open HIGH or CRITICAL findings, or each has a signed accepted-risk line.
- [ ] CodeQL run manually: findings reviewed.
- [ ] `dependency-review` or `npm audit` reviewed for the last dependency changes.
- [ ] Findings and fixes recorded in the security review (PL37, `docs/roadmap/lane-platform.md`).
- [ ] Result entered in the release checklist (PL45, `docs/roadmap/lane-platform.md`).
