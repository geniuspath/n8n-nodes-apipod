import { describe, expect, it, vi } from 'vitest';
import type { IDataObject, IExecuteFunctions, IHttpRequestOptions, INode } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { ApiPod } from '../nodes/ApiPod/ApiPod.node';
import { getTaskStatusPath, normalizeDimensions, parseJsonObject } from '../nodes/ApiPod/helpers';

interface MockContextConfig {
	items?: Array<{ json: IDataObject }>;
	credentials?: IDataObject;
	paramsByItem: Array<Record<string, unknown>>;
	continueOnFail?: boolean;
	httpMock?: ReturnType<typeof vi.fn>;
}

function createMockExecuteFunctions(config: MockContextConfig) {
	const items = config.items ?? config.paramsByItem.map(() => ({ json: {} }));
	const httpMock =
		config.httpMock ??
		vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: {},
		}));

	const node: INode = {
		id: 'test-node-id',
		name: 'APIPod',
		type: 'n8n-nodes-apipod.apiPod',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};

	const ctx = {
		getInputData: () => items,
		getCredentials: vi.fn(async (name: string) => {
			expect(name).toBe('apiPodApi');
			return (
				config.credentials ?? {
					apiKey: 'apipod_test_key',
					baseUrl: 'https://api.apipod.ai/',
				}
			);
		}),
		getNodeParameter: (paramName: string, itemIndex: number, fallbackValue?: unknown) => {
			const itemParams = config.paramsByItem[itemIndex] ?? {};
			if (paramName in itemParams) {
				return itemParams[paramName];
			}
			return fallbackValue;
		},
		getNode: () => node,
		continueOnFail: () => config.continueOnFail ?? false,
		helpers: {
			httpRequestWithAuthentication: httpMock,
		},
	} as unknown as IExecuteFunctions;

	return { ctx, httpMock };
}

describe('ApiPod node execute()', () => {
	const node = new ApiPod();

	it('sends POST /v1/pricing/estimate with normalized string dimensions and optional fields', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { price: 0.35, currency: 'USD' },
		}));

		const { ctx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'estimateCost',
					model: 'seedance-2.6-t2v',
					estimateOptions: {
						dimensions: JSON.stringify({ duration: 5, resolution: '1080p', generate_audio: true }),
						hasVideoMaterial: true,
						referenceVideoSeconds: 4,
						sourceAudioSeconds: 0,
						sourceVideoUrls: 'https://example.com/a.mp4, https://example.com/b.mp4',
						sourceAudioUrls: 'https://example.com/audio.mp3',
						additionalParameters: '{"custom_flag": true}',
					},
				},
			],
			httpMock,
		});

		const result = await node.execute.call(ctx);
		expect(result[0]).toHaveLength(1);
		expect(result[0][0].json).toEqual({
			code: 200,
			message: 'success',
			data: { price: 0.35, currency: 'USD' },
		});
		expect(result[0][0].pairedItem).toEqual({ item: 0 });

		expect(httpMock).toHaveBeenCalledTimes(1);
		const [credName, options] = httpMock.mock.calls[0] as [string, IHttpRequestOptions];
		expect(credName).toBe('apiPodApi');
		expect(options).toEqual({
			method: 'POST',
			url: 'https://api.apipod.ai/v1/pricing/estimate',
			json: true,
			body: {
				custom_flag: true,
				model_id: 'seedance-2.6-t2v',
				dimensions: {
					duration: '5',
					resolution: '1080p',
					generate_audio: 'true',
				},
				has_video_material: true,
				reference_video_seconds: 4,
				source_audio_seconds: 0,
				source_video_urls: ['https://example.com/a.mp4', 'https://example.com/b.mp4'],
				source_audio_urls: ['https://example.com/audio.mp3'],
			},
		});
	});

	it('sends POST /v1/images/generations and omits empty prompt when optional', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { task_id: 'img-task-1' },
		}));

		const { ctx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'generateImage',
					model: 'nano-banana-3',
					prompt: 'Studio product render on dark stone',
					imageOptions: {
						aspectRatio: '16:9',
						resolution: '2K',
						outputFormat: 'png',
						background: 'opaque',
						n: 1,
						imageUrls: 'https://example.com/ref1.png\nhttps://example.com/ref2.png',
						callbackUrl: 'https://n8n.example.com/webhook/img',
						additionalParameters: '{"thinking_level":"medium"}',
					},
				},
				{
					operation: 'generateImage',
					model: 'seedream-5.5-layer',
					prompt: '   ',
					imageOptions: {
						resolution: '2K',
					},
				},
			],
			httpMock,
		});

		const result = await node.execute.call(ctx);
		expect(result[0]).toHaveLength(2);
		expect(httpMock).toHaveBeenCalledTimes(2);

		const firstReq = httpMock.mock.calls[0][1] as IHttpRequestOptions;
		expect(firstReq).toEqual({
			method: 'POST',
			url: 'https://api.apipod.ai/v1/images/generations',
			json: true,
			body: {
				thinking_level: 'medium',
				model: 'nano-banana-3',
				prompt: 'Studio product render on dark stone',
				aspect_ratio: '16:9',
				resolution: '2K',
				output_format: 'png',
				background: 'opaque',
				n: 1,
				image_urls: ['https://example.com/ref1.png', 'https://example.com/ref2.png'],
				callback_url: 'https://n8n.example.com/webhook/img',
			},
		});

		const secondReq = httpMock.mock.calls[1][1] as IHttpRequestOptions;
		expect(secondReq.body).toEqual({
			model: 'seedream-5.5-layer',
			resolution: '2K',
		});
		expect((secondReq.body as IDataObject).prompt).toBeUndefined();
	});

	it('sends POST /v1/videos/generations with videoOptions.callbackUrl mapped to callback_url', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { task_id: 'vid-task-1', status: 'pending' },
		}));

		const { ctx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'generateVideo',
					model: 'seedance-2.6-i2v',
					prompt: 'Smooth cinematic orbit',
					videoOptions: {
						aspectRatio: '16:9',
						callbackUrl: 'https://n8n.example.com/webhook/apipod-video',
						duration: 5,
						resolution: '1080p',
						generateAudio: true,
						imageUrl: 'https://example.com/frame1.png',
						negativePrompt: 'blurry, jitter',
						additionalParameters: '{"output_format":"mp4","return_last_frame":true}',
					},
				},
			],
			httpMock,
		});

		const result = await node.execute.call(ctx);
		expect(result[0][0].json).toEqual({
			code: 200,
			message: 'success',
			data: { task_id: 'vid-task-1', status: 'pending' },
		});

		const req = httpMock.mock.calls[0][1] as IHttpRequestOptions;
		expect(req).toEqual({
			method: 'POST',
			url: 'https://api.apipod.ai/v1/videos/generations',
			json: true,
			body: {
				output_format: 'mp4',
				return_last_frame: true,
				model: 'seedance-2.6-i2v',
				prompt: 'Smooth cinematic orbit',
				callback_url: 'https://n8n.example.com/webhook/apipod-video',
				aspect_ratio: '16:9',
				duration: 5,
				resolution: '1080p',
				generate_audio: true,
				image_url: 'https://example.com/frame1.png',
				negative_prompt: 'blurry, jitter',
			},
		});
	});

	it('sends POST /v1/audio/generations with strict non-empty field serialization', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { task_id: 'aud-task-1', status: 'pending' },
		}));

		const { ctx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'generateAudio',
					model: 'seed-audio-1.5-dubbing',
					prompt: '',
					audioOptions: {
						videoUrl: 'https://example.com/clip.mp4',
						targetLanguage: 'ja',
						outputFormat: 'wav',
						callbackUrl: 'https://n8n.example.com/webhook/audio',
					},
				},
			],
			httpMock,
		});

		await node.execute.call(ctx);

		const req = httpMock.mock.calls[0][1] as IHttpRequestOptions;
		expect(req).toEqual({
			method: 'POST',
			url: 'https://api.apipod.ai/v1/audio/generations',
			json: true,
			body: {
				model: 'seed-audio-1.5-dubbing',
				video_url: 'https://example.com/clip.mp4',
				target_language: 'ja',
				output_format: 'wav',
				callback_url: 'https://n8n.example.com/webhook/audio',
			},
		});
		expect((req.body as IDataObject).prompt).toBeUndefined();
	});

	it('routes GET task status to modality-specific endpoints with URL encoding', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { task_id: 'abc/123', status: 'completed', result: ['https://cdn.example.com/out.mp4'] },
		}));

		const { ctx } = createMockExecuteFunctions({
			paramsByItem: [
				{ operation: 'getTaskStatus', taskType: 'video', taskId: 'abc/123' },
				{ operation: 'getTaskStatus', taskType: 'image', taskId: 'img-99' },
				{ operation: 'getTaskStatus', taskType: 'audio', taskId: 'aud-42' },
			],
			httpMock,
		});

		const result = await node.execute.call(ctx);
		expect(result[0]).toHaveLength(3);

		expect(httpMock.mock.calls[0][1]).toEqual({
			method: 'GET',
			url: 'https://api.apipod.ai/v1/videos/status/abc%2F123',
			json: true,
		});
		expect(httpMock.mock.calls[1][1]).toEqual({
			method: 'GET',
			url: 'https://api.apipod.ai/v1/images/status/img-99',
			json: true,
		});
		expect(httpMock.mock.calls[2][1]).toEqual({
			method: 'GET',
			url: 'https://api.apipod.ai/v1/audio/status/aud-42',
			json: true,
		});
	});

	it('returns error items and keeps processing remaining items when continueOnFail is enabled', async () => {
		const httpMock = vi
			.fn()
			.mockRejectedValueOnce(new Error('Task not found'))
			.mockResolvedValueOnce({
				code: 200,
				message: 'success',
				data: { task_id: 'ok-2', status: 'completed' },
			});

		const { ctx } = createMockExecuteFunctions({
			continueOnFail: true,
			paramsByItem: [
				{ operation: 'getTaskStatus', taskType: 'video', taskId: 'missing-1' },
				{ operation: 'getTaskStatus', taskType: 'video', taskId: 'ok-2' },
			],
			httpMock,
		});

		const result = await node.execute.call(ctx);
		expect(result[0]).toEqual([
			{ json: { error: 'Task not found' }, pairedItem: { item: 0 } },
			{
				json: {
					code: 200,
					message: 'success',
					data: { task_id: 'ok-2', status: 'completed' },
				},
				pairedItem: { item: 1 },
			},
		]);
	});

	it('throws NodeApiError for HTTP errors and NodeOperationError for invalid JSON inputs', async () => {
		const apiError = Object.assign(new Error('Unauthorized'), { statusCode: 401 });
		const { ctx: apiCtx } = createMockExecuteFunctions({
			paramsByItem: [{ operation: 'getTaskStatus', taskType: 'video', taskId: 't-1' }],
			httpMock: vi.fn().mockRejectedValue(apiError),
		});
		await expect(node.execute.call(apiCtx)).rejects.toMatchObject({
			constructor: NodeApiError,
			context: { itemIndex: 0 },
		});

		const preWrappedApiError = new NodeApiError(
			{
				id: 'n1',
				name: 'APIPod',
				type: 'n8n-nodes-apipod.apiPod',
				typeVersion: 1,
				position: [0, 0],
				parameters: {},
			},
			{ message: 'Rate limited', statusCode: 429 },
		);
		const { ctx: preWrappedApiCtx } = createMockExecuteFunctions({
			paramsByItem: [{ operation: 'getTaskStatus', taskType: 'video', taskId: 't-2' }],
			httpMock: vi.fn().mockRejectedValue(preWrappedApiError),
		});
		await expect(node.execute.call(preWrappedApiCtx)).rejects.toBeInstanceOf(NodeApiError);

		const { ctx: jsonCtx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'generateVideo',
					model: 'seedance-2.6-t2v',
					prompt: 'test',
					videoOptions: {
						additionalParameters: '{invalid-json',
					},
				},
			],
		});
		await expect(node.execute.call(jsonCtx)).rejects.toMatchObject({
			constructor: NodeOperationError,
			context: { itemIndex: 0 },
		});

		const { ctx: emptyTaskCtx } = createMockExecuteFunctions({
			paramsByItem: [{ operation: 'getTaskStatus', taskType: 'image', taskId: '   ' }],
		});
		await expect(node.execute.call(emptyTaskCtx)).rejects.toBeInstanceOf(NodeOperationError);

		const { ctx: unsupportedOpCtx } = createMockExecuteFunctions({
			paramsByItem: [{ operation: 'unknownOp' }],
		});
		await expect(node.execute.call(unsupportedOpCtx)).rejects.toBeInstanceOf(NodeOperationError);

		const mockNode: INode = {
			id: 'helper-node',
			name: 'APIPod',
			type: 'n8n-nodes-apipod.apiPod',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		};
		expect(() => parseJsonObject('[1,2]', 'Dimensions', mockNode, 3)).toThrow(NodeOperationError);
		expect(() => parseJsonObject(123, 'Dimensions', mockNode, 3)).toThrow(NodeOperationError);
		expect(() => parseJsonObject('{bad', 'Dimensions', mockNode, 3)).toThrow(NodeOperationError);
		expect(() => normalizeDimensions('"not-an-object"', mockNode, 3)).toThrow(NodeOperationError);
		expect(() => getTaskStatusPath('video', '  ', mockNode, 1)).toThrow(NodeOperationError);
		expect(() =>
			getTaskStatusPath('unknown' as unknown as 'video', 'abc', mockNode, 1),
		).toThrow(NodeOperationError);
	});

	it('handles null, undefined, and numeric expression inputs safely without TypeError', async () => {
		const httpMock = vi.fn(async () => ({
			code: 200,
			message: 'success',
			data: { task_id: '12345', status: 'completed' },
		}));

		const { ctx: numericCtx } = createMockExecuteFunctions({
			credentials: {
				apiKey: 'apipod_test_key',
				baseUrl: null,
			},
			paramsByItem: [
				{
					operation: 'getTaskStatus',
					taskType: 'video',
					taskId: 12345,
				},
				{
					operation: 'generateVideo',
					model: 'seedance-2.6-t2v',
					prompt: null,
					videoOptions: {
						aspectRatio: null,
						callbackUrl: undefined,
						resolution: 1080,
						imageUrl: undefined,
					},
				},
			],
			httpMock,
		});

		const result = await node.execute.call(numericCtx);
		expect(result[0]).toHaveLength(2);
		expect(httpMock.mock.calls[0][1]).toEqual({
			method: 'GET',
			url: 'https://api.apipod.ai/v1/videos/status/12345',
			json: true,
		});
		expect(httpMock.mock.calls[1][1]).toEqual({
			method: 'POST',
			url: 'https://api.apipod.ai/v1/videos/generations',
			json: true,
			body: {
				model: 'seedance-2.6-t2v',
				resolution: '1080',
			},
		});

		const { ctx: nullModelCtx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'generateImage',
					model: null,
					prompt: undefined,
					imageOptions: {},
				},
			],
		});
		await expect(node.execute.call(nullModelCtx)).rejects.toBeInstanceOf(NodeOperationError);

		const { ctx: nullTaskIdCtx } = createMockExecuteFunctions({
			paramsByItem: [
				{
					operation: 'getTaskStatus',
					taskType: 'audio',
					taskId: null,
				},
			],
		});
		await expect(node.execute.call(nullTaskIdCtx)).rejects.toBeInstanceOf(NodeOperationError);
	});
});
