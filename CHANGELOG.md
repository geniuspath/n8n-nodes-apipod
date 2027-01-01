# Changelog

All notable changes to `n8n-nodes-apipod` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.3] - 2027-01-01

### Fixed

- Resolve all `@n8n/scan-community-package` errors and warnings for n8n Verified Community Node compliance:
  - Add light and dark SVG icons (`apipod.svg` and `apipod.dark.svg`) to both `ApiPodApi` credentials and `ApiPod` node, and bundle all icon assets into `dist/`.
  - Enable `usableAsTool: true` on the `ApiPod` node description.
  - Add `"Root Nodes"` to `subcategories.AI` in `nodes/ApiPod/ApiPod.node.json` so the node appears in standard n8n node search.
  - Replace string literals `'main'` with `NodeConnectionTypes.Main` in `inputs` and `outputs`.
  - Enforce `NodeApiError` and `NodeOperationError` across all `ApiPod` node and helper error paths (no raw `Error` throws or bare re-throws).
  - Update `peerDependencies.n8n-workflow` to `"*"`.
  - Mark `prompt` as `required: true` and move optional `dimensions` (`Estimate Cost`) and `callbackUrl` (`Generate Video`) into their respective `Additional Fields` collections, updating all bundled workflow templates accordingly.

## [0.1.2] - 2027-01-01

### Changed

- Update official maintainer `author.email` in `package.json` to `api@apipod.ai` for n8n Verified Community Node review.

## [0.1.1] - 2027-01-01

### Changed

- Switch npm release pipeline (`publish.yml`) to keyless GitHub Actions OIDC Trusted Publishing on Node.js 24 (`npm >= 11.5.1`) without static `NPM_TOKEN`.

## [0.1.0] - 2026-01-01

### Added

- Official lightweight n8n community node `n8n-nodes-apipod` with zero runtime dependencies.
- `ApiPodApi` credential type with Bearer token authentication and built-in connectivity test against `GET /v1/account/status`.
- `ApiPod` node supporting five core operations aligned with APIPod `/v1/*` APIs:
  - **Estimate Cost** (`POST /v1/pricing/estimate`)
  - **Generate Image** (`POST /v1/images/generations`)
  - **Generate Video** (`POST /v1/videos/generations` with native top-level `callback_url` webhook support)
  - **Generate Audio** (`POST /v1/audio/generations`)
  - **Get Task Status** (`GET /v1/{videos|images|audio}/status/{taskId}`)
- Three validated, ready-to-import n8n workflow templates in `workflows/`.
- GitHub Actions CI (`ci.yml`) and tag-triggered npm provenance publish pipeline (`publish.yml`).
