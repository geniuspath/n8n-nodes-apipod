# n8n-nodes-apipod

Official lightweight [n8n](https://n8n.io/) community node for **[APIPod](https://www.apipod.ai/agent)** — unified API access to multimodal AI video, image, and audio generation models with live pre-flight cost estimation and zero-polling webhook callbacks.

- **Zero runtime dependencies** — uses n8n's built-in authenticated HTTP helper (`httpRequestWithAuthentication`) for minimal footprint and clean supply-chain security.
- **Native zero-polling callbacks** — pass your n8n Webhook URL via `Additional Fields → Callback URL` (`callback_url`) so APIPod pushes finished or failed tasks straight back into n8n.
- **Real-time cost guard** — call **Estimate Cost** before launching batch or high-resolution jobs to prevent unexpected spend.
- **Future-proof model support** — every generation operation accepts an `Additional Parameters (JSON)` override so newly released models and model-specific parameters work on day one without upgrading the node.

## Supported Flagship Models

Explore live capabilities, parameter specs, and pricing across the APIPod model catalog:

- **Video**: [Seedance 2.6](https://www.apipod.ai/models/seedance-2.6) (`seedance-2.6-t2v`, `seedance-2.6-i2v`, `seedance-2.6-r2v`), [Kling 4.5](https://www.apipod.ai/models/kling-4.5) (`kling-4.5-preview-t2v`, `kling-4.5-preview-i2v`, `kling-4.5-preview-r2v`), and other video series.
- **Image**: [Nano Banana 3](https://www.apipod.ai/models/nano-banana-3) (`nano-banana-3`), Seedream 5.5 (`seedream-5.5`, `seedream-5.5-edit`), and other image series.
- **Audio**: Seed Audio 1.5 (`seed-audio-1.5-t2a`, `seed-audio-1.5-v2a`, `seed-audio-1.5-dubbing`, `seed-audio-1.5-separation`).

For interactive live cost simulations, use the [APIPod Pricing Calculator](https://www.apipod.ai/pricing/calculator) or call the **Estimate Cost** operation directly inside your workflow.

---

## Installation

### Option 1: Install in n8n UI (Recommended)

1. Open your n8n instance and go to **Settings → Community Nodes**.
2. Click **Install**.
3. Enter `n8n-nodes-apipod`, confirm the risk prompt, and click **Install**.
4. Reload the editor — **APIPod** will appear in the node panel.

### Option 2: Install via npm (Self-Hosted / Docker)

```bash
npm install n8n-nodes-apipod
```

Restart n8n after installation.

---

## Credentials Setup

1. Create an API key in your [APIPod Console](https://www.apipod.ai/agent).
2. In n8n, create a new **APIPod API** credential:
   - **API Key**: Your APIPod API key (sent as `Authorization: Bearer <api_key>`).
   - **Base URL**: `https://api.apipod.ai` (default; override only if routing through a custom gateway).
3. Click **Test** — n8n verifies connectivity against `GET /v1/account/status` with zero billing side effects.

---

## Operations

All endpoints follow APIPod's standard JSON envelope (`{ "code": 200, "message": "success", "data": { ... } }`).

| Operation | HTTP Endpoint | Purpose |
| --- | --- | --- |
| **Estimate Cost** | `POST /v1/pricing/estimate` | Returns live USD cost estimate (`data.price`, `data.currency`, `data.breakdown`) for a `model_id` and `dimensions` map. |
| **Generate Image** | `POST /v1/images/generations` | Submits an async image generation or editing job and returns `data.task_id`. Supports `aspect_ratio`, `resolution`, `quality`, `size`, `n`, `output_format`, `background`, `image_urls`, `mask_url`, `callback_url`, and extra JSON params. |
| **Generate Video** | `POST /v1/videos/generations` | Submits an async video generation job and returns `data.task_id` and `data.status`. Supports `callback_url` webhook delivery plus `duration`, `aspect_ratio`, `resolution`, `generate_audio`, `image_url`, `image_urls`, `video_urls`, `audio_urls`, `first_frame_image`, `last_frame_image`, `negative_prompt`, and extra JSON params under `Additional Fields`. |
| **Generate Audio** | `POST /v1/audio/generations` | Submits an async audio task (`t2a`, `v2a`, `dubbing`, `separation`) and returns `data.task_id` and `data.status`. Supports `prompt`, `video_url`, `audio_url`, `audio_urls`, `image_urls`, `target_language`, `output_format`, `callback_url`, and extra JSON params. |
| **Get Task Status** | `GET /v1/{videos\|images\|audio}/status/{taskId}` | Queries task progress and results (`pending`, `processing`, `completed`, `failed`, `cancelled`) with final `result` URLs and `usage.cost` upon completion. |

### Zero-Polling Webhook Callback Payload

When `callback_url` is provided on **Generate Video**, **Generate Image**, or **Generate Audio**, APIPod sends an HTTP `POST` request to your n8n Webhook node when the task reaches a terminal state (`completed` or `failed`):

```json
{
  "task_id": "550e8400-e29b-41d4-a716-446655440000",
  "request_id": "req_...",
  "status": "completed",
  "result": ["https://cdn.example.com/output.mp4"],
  "usage": {
    "cost": 0.42
  },
  "created_at": "2026-01-01T00:00:00Z",
  "completed_at": "2026-01-01T00:01:12Z"
}
```

---

## Ready-to-Import n8n Workflow Templates

Three validated templates are bundled in [`workflows/`](./workflows):

1. **[`workflows/01-video-generation-webhook-no-polling.json`](./workflows/01-video-generation-webhook-no-polling.json)**
   Trigger → **Estimate Cost** → **Generate Video** with `callback_url` pointing to an n8n Webhook node → zero-polling completion & error handler.
2. **[`workflows/02-image-to-video-creative-pipeline.json`](./workflows/02-image-to-video-creative-pipeline.json)**
   Generate a 2K keyframe image with [Nano Banana 3](https://www.apipod.ai/models/nano-banana-3) (or Seedream 5.5) → wait & check image status → animate into 1080p video via [Seedance 2.6](https://www.apipod.ai/models/seedance-2.6) (or [Kling 4.5](https://www.apipod.ai/models/kling-4.5)) → poll until final output.
3. **[`workflows/03-cost-guard-multimodal-batch.json`](./workflows/03-cost-guard-multimodal-batch.json)**
   Batch job list → **Estimate Cost** per item → IF budget guard against your per-item `max_budget_usd` cap → Switch router dispatching approved jobs to **Generate Image**, **Generate Video**, or **Generate Audio**.

### How to Import a Template

1. In n8n, open a new workflow and click the top-right **⋯** menu → **Import from File...**.
2. Select any JSON file from `workflows/`.
3. Attach your **APIPod API** credential to each **APIPod** node and update placeholder URLs (such as the webhook URL in Template 01).

---

## Development

```bash
pnpm install
pnpm run lint
pnpm run build
pnpm test
npm pack --dry-run
```

## Links

- [APIPod Agent & Developer Hub](https://www.apipod.ai/agent)
- [Live Pricing Calculator](https://www.apipod.ai/pricing/calculator)
- [Seedance 2.6 Model Guide](https://www.apipod.ai/models/seedance-2.6)
- [Kling 4.5 Model Guide](https://www.apipod.ai/models/kling-4.5)
- [Nano Banana 3 Model Guide](https://www.apipod.ai/models/nano-banana-3)

## License

[MIT](./LICENSE)
