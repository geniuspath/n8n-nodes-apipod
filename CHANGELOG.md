# Changelog

All notable changes to `n8n-nodes-apipod` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
