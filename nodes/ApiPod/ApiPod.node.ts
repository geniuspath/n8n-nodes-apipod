import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import {
	getTaskStatusPath,
	normalizeBaseUrl,
	normalizeDimensions,
	parseCsvUrls,
	parseJsonObject,
	setIfBoolean,
	setIfNonEmpty,
	setIfNumber,
	toTrimmedString,
	type TaskType,
} from './helpers';

export class ApiPod implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'APIPod',
		name: 'apiPod',
		icon: 'file:apipod.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Generate AI videos, images, and audio, estimate costs, and track async tasks via APIPod',
		defaults: {
			name: 'APIPod',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'apiPodApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Estimate Cost',
						value: 'estimateCost',
						description: 'Estimate USD cost before submitting a generation request',
						action: 'Estimate request cost',
					},
					{
						name: 'Generate Audio',
						value: 'generateAudio',
						description: 'Submit an asynchronous audio generation, dubbing, or separation task',
						action: 'Generate audio',
					},
					{
						name: 'Generate Image',
						value: 'generateImage',
						description: 'Submit an asynchronous image generation or editing task',
						action: 'Generate image',
					},
					{
						name: 'Generate Video',
						value: 'generateVideo',
						description: 'Submit an asynchronous video generation task with optional webhook callback',
						action: 'Generate video',
					},
					{
						name: 'Get Task Status',
						value: 'getTaskStatus',
						description: 'Check status and results of an asynchronous image, video, or audio task',
						action: 'Get task status',
					},
				],
				default: 'generateVideo',
			},

			// Shared Model field for estimate / image / video / audio
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. seedance-2.6-t2v',
				description:
					'APIPod model ID (for example: seedance-2.6-t2v, kling-4.5-preview-i2v, nano-banana-3, seedream-5.5, seed-audio-1.5-t2a)',
				displayOptions: {
					show: {
						operation: ['estimateCost', 'generateImage', 'generateVideo', 'generateAudio'],
					},
				},
			},

			// Estimate Cost parameters
			{
				displayName: 'Dimensions (JSON)',
				name: 'dimensions',
				type: 'json',
				default: '{}',
				description:
					'Billing dimensions as key-value pairs (for example: {"duration": "5", "resolution": "1080p", "generate_audio": "true"})',
				displayOptions: {
					show: {
						operation: ['estimateCost'],
					},
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'estimateOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['estimateCost'],
					},
				},
				options: [
					{
						displayName: 'Additional Parameters (JSON)',
						name: 'additionalParameters',
						type: 'json',
						default: '{}',
						description: 'Extra top-level JSON fields merged into the estimate request body',
					},
					{
						displayName: 'Has Video Material',
						name: 'hasVideoMaterial',
						type: 'boolean',
						default: false,
						description: 'Whether the request includes reference or source video material',
					},
					{
						displayName: 'Reference Video Seconds',
						name: 'referenceVideoSeconds',
						type: 'number',
						typeOptions: {
							minValue: 0,
						},
						default: 0,
						description:
							'Total input or reference video duration in seconds when no source video URLs are supplied',
					},
					{
						displayName: 'Source Audio Seconds',
						name: 'sourceAudioSeconds',
						type: 'number',
						typeOptions: {
							minValue: 0,
						},
						default: 0,
						description:
							'Input audio duration in seconds for audio-driven models when no source audio URLs are supplied',
					},
					{
						displayName: 'Source Audio URLs',
						name: 'sourceAudioUrls',
						type: 'string',
						default: '',
						description: 'Comma-separated or newline-separated source audio URLs',
					},
					{
						displayName: 'Source Video URLs',
						name: 'sourceVideoUrls',
						type: 'string',
						default: '',
						description: 'Comma-separated or newline-separated source video URLs',
					},
				],
			},

			// Shared Prompt field for image / video / audio
			{
				displayName: 'Prompt',
				name: 'prompt',
				type: 'string',
				typeOptions: {
					rows: 4,
				},
				default: '',
				description:
					'Text prompt describing what to generate (optional for models that do not require a prompt, such as audio dubbing or layer splitting)',
				displayOptions: {
					show: {
						operation: ['generateImage', 'generateVideo', 'generateAudio'],
					},
				},
			},

			// Native top-level Callback URL for Generate Video (zero-polling webhook)
			{
				displayName: 'Callback URL (Webhook)',
				name: 'callbackUrl',
				type: 'string',
				default: '',
				placeholder: 'e.g. https://your-n8n.example.com/webhook/apipod-video-done',
				description:
					'Webhook URL sent as callback_url to APIPod so finished or failed tasks push results directly without polling',
				displayOptions: {
					show: {
						operation: ['generateVideo'],
					},
				},
			},

			// Generate Image options
			{
				displayName: 'Additional Fields',
				name: 'imageOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['generateImage'],
					},
				},
				options: [
					{
						displayName: 'Additional Parameters (JSON)',
						name: 'additionalParameters',
						type: 'json',
						default: '{}',
						description:
							'Extra model-specific JSON parameters merged into the request body (for example: thinking_level, google_search, task, seed)',
					},
					{
						displayName: 'Aspect Ratio',
						name: 'aspectRatio',
						type: 'string',
						default: '',
						placeholder: 'e.g. 16:9',
						description: 'Output aspect ratio (for example: 1:1, 16:9, 9:16, 3:4, auto)',
					},
					{
						displayName: 'Background',
						name: 'background',
						type: 'options',
						options: [
							{ name: 'Auto', value: 'auto' },
							{ name: 'Opaque', value: 'opaque' },
							{ name: 'Transparent', value: 'transparent' },
						],
						default: 'auto',
						description: 'Background transparency mode for models that support it',
					},
					{
						displayName: 'Callback URL',
						name: 'callbackUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://your-n8n.example.com/webhook/apipod-image-done',
						description: 'Webhook URL (callback_url) notified when the image task finishes',
					},
					{
						displayName: 'Count (N)',
						name: 'n',
						type: 'number',
						typeOptions: {
							minValue: 1,
							maxValue: 10,
						},
						default: 1,
						description: 'Number of images to generate',
					},
					{
						displayName: 'Image URLs',
						name: 'imageUrls',
						type: 'string',
						default: '',
						description:
							'Comma-separated or newline-separated reference image URLs for editing or image-guided generation',
					},
					{
						displayName: 'Mask URL',
						name: 'maskUrl',
						type: 'string',
						default: '',
						description: 'Inpaint mask image URL or data URI',
					},
					{
						displayName: 'Output Format',
						name: 'outputFormat',
						type: 'options',
						options: [
							{ name: 'JPEG', value: 'jpeg' },
							{ name: 'PNG', value: 'png' },
							{ name: 'WebP', value: 'webp' },
						],
						default: 'png',
						description: 'Desired image file format',
					},
					{
						displayName: 'Quality',
						name: 'quality',
						type: 'string',
						default: '',
						placeholder: 'e.g. 2K',
						description: 'Quality tier supported by the selected image model',
					},
					{
						displayName: 'Resolution',
						name: 'resolution',
						type: 'string',
						default: '',
						placeholder: 'e.g. 2K',
						description: 'Resolution tier (for example: 1K, 1.5K, 2K, 4K)',
					},
					{
						displayName: 'Size',
						name: 'size',
						type: 'string',
						default: '',
						placeholder: 'e.g. 1024x1024',
						description: 'Explicit output dimensions for models that accept size',
					},
				],
			},

			// Generate Video options
			{
				displayName: 'Additional Fields',
				name: 'videoOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['generateVideo'],
					},
				},
				options: [
					{
						displayName: 'Additional Parameters (JSON)',
						name: 'additionalParameters',
						type: 'json',
						default: '{}',
						description:
							'Extra model-specific JSON parameters merged into the request body (for example: role, output_format, web_search, return_last_frame, seeds, draft)',
					},
					{
						displayName: 'Aspect Ratio',
						name: 'aspectRatio',
						type: 'string',
						default: '',
						placeholder: 'e.g. 16:9',
						description: 'Video aspect ratio (for example: 16:9, 9:16, 1:1, auto)',
					},
					{
						displayName: 'Audio URLs',
						name: 'audioUrls',
						type: 'string',
						default: '',
						description: 'Comma-separated or newline-separated reference audio URLs',
					},
					{
						displayName: 'Duration (Seconds)',
						name: 'duration',
						type: 'number',
						typeOptions: {
							minValue: 1,
						},
						default: 5,
						description: 'Target video duration in seconds',
					},
					{
						displayName: 'First Frame Image URL',
						name: 'firstFrameImage',
						type: 'string',
						default: '',
						description: 'Explicit first-frame image URL for frame-guided video generation',
					},
					{
						displayName: 'Generate Audio',
						name: 'generateAudio',
						type: 'boolean',
						default: true,
						description: 'Whether to generate synchronized native audio alongside the video',
					},
					{
						displayName: 'Image URL',
						name: 'imageUrl',
						type: 'string',
						default: '',
						description: 'Single reference image URL for image-to-video models',
					},
					{
						displayName: 'Image URLs',
						name: 'imageUrls',
						type: 'string',
						default: '',
						description:
							'Comma-separated or newline-separated reference image URLs (for I2V or R2V models)',
					},
					{
						displayName: 'Last Frame Image URL',
						name: 'lastFrameImage',
						type: 'string',
						default: '',
						description: 'Explicit last-frame image URL for first/last frame transitions',
					},
					{
						displayName: 'Negative Prompt',
						name: 'negativePrompt',
						type: 'string',
						default: '',
						description: 'Elements to avoid in the generated video',
					},
					{
						displayName: 'Resolution',
						name: 'resolution',
						type: 'string',
						default: '',
						placeholder: 'e.g. 1080p',
						description: 'Output video resolution (for example: 480p, 720p, 1080p)',
					},
					{
						displayName: 'Video URLs',
						name: 'videoUrls',
						type: 'string',
						default: '',
						description:
							'Comma-separated or newline-separated reference or source video URLs',
					},
				],
			},

			// Generate Audio options
			{
				displayName: 'Additional Fields',
				name: 'audioOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['generateAudio'],
					},
				},
				options: [
					{
						displayName: 'Additional Parameters (JSON)',
						name: 'additionalParameters',
						type: 'json',
						default: '{}',
						description: 'Extra model-specific JSON parameters merged into the request body',
					},
					{
						displayName: 'Audio URL',
						name: 'audioUrl',
						type: 'string',
						default: '',
						description: 'Primary source audio URL (required for audio separation models)',
					},
					{
						displayName: 'Audio URLs',
						name: 'audioUrls',
						type: 'string',
						default: '',
						description: 'Comma-separated or newline-separated reference audio URLs',
					},
					{
						displayName: 'Callback URL',
						name: 'callbackUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://your-n8n.example.com/webhook/apipod-audio-done',
						description: 'Webhook URL (callback_url) notified when the audio task finishes',
					},
					{
						displayName: 'Image URLs',
						name: 'imageUrls',
						type: 'string',
						default: '',
						description: 'Comma-separated or newline-separated reference image URLs',
					},
					{
						displayName: 'Output Format',
						name: 'outputFormat',
						type: 'options',
						options: [
							{ name: 'MP3', value: 'mp3' },
							{ name: 'WAV', value: 'wav' },
						],
						default: 'mp3',
						description: 'Output audio container format',
					},
					{
						displayName: 'Target Language',
						name: 'targetLanguage',
						type: 'string',
						default: '',
						placeholder: 'e.g. en',
						description:
							'Target dubbing language code (for example: en, zh, ja, ko, de, fr, es-ES)',
					},
					{
						displayName: 'Video URL',
						name: 'videoUrl',
						type: 'string',
						default: '',
						description:
							'Primary source video URL (required for video-to-audio and video dubbing models)',
					},
				],
			},

			// Get Task Status parameters
			{
				displayName: 'Task Type',
				name: 'taskType',
				type: 'options',
				required: true,
				options: [
					{
						name: 'Audio',
						value: 'audio',
						description: 'Query GET /v1/audio/status/{taskId}',
					},
					{
						name: 'Image',
						value: 'image',
						description: 'Query GET /v1/images/status/{taskId}',
					},
					{
						name: 'Video',
						value: 'video',
						description: 'Query GET /v1/videos/status/{taskId}',
					},
				],
				default: 'video',
				description: 'Modality of the asynchronous task',
				displayOptions: {
					show: {
						operation: ['getTaskStatus'],
					},
				},
			},
			{
				displayName: 'Task ID',
				name: 'taskId',
				type: 'string',
				required: true,
				default: '',
				placeholder: 'e.g. 550e8400-e29b-41d4-a716-446655440000',
				description: 'Task ID returned by Generate Image, Generate Video, or Generate Audio',
				displayOptions: {
					show: {
						operation: ['getTaskStatus'],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('apiPodApi');
		const baseUrl = normalizeBaseUrl(credentials.baseUrl);

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = toTrimmedString(this.getNodeParameter('operation', i));
				let method: IHttpRequestMethods = 'POST';
				let endpoint = '';
				let body: IDataObject | undefined;

				if (operation === 'estimateCost') {
					const modelId = toTrimmedString(this.getNodeParameter('model', i));
					if (!modelId) {
						throw new NodeOperationError(this.getNode(), 'Model is required', { itemIndex: i });
					}
					const rawDimensions = this.getNodeParameter('dimensions', i);
					const options = this.getNodeParameter('estimateOptions', i, {}) as IDataObject;
					const extraParams = parseJsonObject(
						options.additionalParameters,
						'Additional Parameters',
					);

					body = {
						...extraParams,
						model_id: modelId,
					};

					const dimensions = normalizeDimensions(rawDimensions);
					if (Object.keys(dimensions).length > 0) {
						body.dimensions = dimensions;
					}
					setIfBoolean(body, 'has_video_material', options.hasVideoMaterial);
					setIfNumber(body, 'reference_video_seconds', options.referenceVideoSeconds);
					setIfNumber(body, 'source_audio_seconds', options.sourceAudioSeconds);

					const sourceVideoUrls = parseCsvUrls(options.sourceVideoUrls);
					if (sourceVideoUrls.length > 0) {
						body.source_video_urls = sourceVideoUrls;
					}
					const sourceAudioUrls = parseCsvUrls(options.sourceAudioUrls);
					if (sourceAudioUrls.length > 0) {
						body.source_audio_urls = sourceAudioUrls;
					}

					endpoint = '/v1/pricing/estimate';
				} else if (operation === 'generateImage') {
					const model = toTrimmedString(this.getNodeParameter('model', i));
					if (!model) {
						throw new NodeOperationError(this.getNode(), 'Model is required', { itemIndex: i });
					}
					const prompt = toTrimmedString(this.getNodeParameter('prompt', i, ''));
					const options = this.getNodeParameter('imageOptions', i, {}) as IDataObject;
					const extraParams = parseJsonObject(
						options.additionalParameters,
						'Additional Parameters',
					);

					body = {
						...extraParams,
						model,
					};

					setIfNonEmpty(body, 'prompt', prompt);
					setIfNonEmpty(body, 'aspect_ratio', options.aspectRatio);
					setIfNonEmpty(body, 'background', options.background);
					setIfNonEmpty(body, 'callback_url', options.callbackUrl);
					setIfNumber(body, 'n', options.n);
					setIfNonEmpty(body, 'mask_url', options.maskUrl);
					setIfNonEmpty(body, 'output_format', options.outputFormat);
					setIfNonEmpty(body, 'quality', options.quality);
					setIfNonEmpty(body, 'resolution', options.resolution);
					setIfNonEmpty(body, 'size', options.size);

					const imageUrls = parseCsvUrls(options.imageUrls);
					if (imageUrls.length > 0) {
						body.image_urls = imageUrls;
					}

					endpoint = '/v1/images/generations';
				} else if (operation === 'generateVideo') {
					const model = toTrimmedString(this.getNodeParameter('model', i));
					if (!model) {
						throw new NodeOperationError(this.getNode(), 'Model is required', { itemIndex: i });
					}
					const prompt = toTrimmedString(this.getNodeParameter('prompt', i, ''));
					const callbackUrl = toTrimmedString(this.getNodeParameter('callbackUrl', i, ''));
					const options = this.getNodeParameter('videoOptions', i, {}) as IDataObject;
					const extraParams = parseJsonObject(
						options.additionalParameters,
						'Additional Parameters',
					);

					body = {
						...extraParams,
						model,
					};

					setIfNonEmpty(body, 'prompt', prompt);
					setIfNonEmpty(body, 'callback_url', callbackUrl);
					setIfNonEmpty(body, 'aspect_ratio', options.aspectRatio);
					setIfNumber(body, 'duration', options.duration);
					setIfNonEmpty(body, 'first_frame_image', options.firstFrameImage);
					setIfBoolean(body, 'generate_audio', options.generateAudio);
					setIfNonEmpty(body, 'image_url', options.imageUrl);
					setIfNonEmpty(body, 'last_frame_image', options.lastFrameImage);
					setIfNonEmpty(body, 'negative_prompt', options.negativePrompt);
					setIfNonEmpty(body, 'resolution', options.resolution);

					const imageUrls = parseCsvUrls(options.imageUrls);
					if (imageUrls.length > 0) {
						body.image_urls = imageUrls;
					}
					const videoUrls = parseCsvUrls(options.videoUrls);
					if (videoUrls.length > 0) {
						body.video_urls = videoUrls;
					}
					const audioUrls = parseCsvUrls(options.audioUrls);
					if (audioUrls.length > 0) {
						body.audio_urls = audioUrls;
					}

					endpoint = '/v1/videos/generations';
				} else if (operation === 'generateAudio') {
					const model = toTrimmedString(this.getNodeParameter('model', i));
					if (!model) {
						throw new NodeOperationError(this.getNode(), 'Model is required', { itemIndex: i });
					}
					const prompt = toTrimmedString(this.getNodeParameter('prompt', i, ''));
					const options = this.getNodeParameter('audioOptions', i, {}) as IDataObject;
					const extraParams = parseJsonObject(
						options.additionalParameters,
						'Additional Parameters',
					);

					body = {
						...extraParams,
						model,
					};

					setIfNonEmpty(body, 'prompt', prompt);
					setIfNonEmpty(body, 'audio_url', options.audioUrl);
					setIfNonEmpty(body, 'callback_url', options.callbackUrl);
					setIfNonEmpty(body, 'output_format', options.outputFormat);
					setIfNonEmpty(body, 'target_language', options.targetLanguage);
					setIfNonEmpty(body, 'video_url', options.videoUrl);

					const audioUrls = parseCsvUrls(options.audioUrls);
					if (audioUrls.length > 0) {
						body.audio_urls = audioUrls;
					}
					const imageUrls = parseCsvUrls(options.imageUrls);
					if (imageUrls.length > 0) {
						body.image_urls = imageUrls;
					}

					endpoint = '/v1/audio/generations';
				} else if (operation === 'getTaskStatus') {
					const taskType = toTrimmedString(this.getNodeParameter('taskType', i)) as TaskType;
					const taskId = this.getNodeParameter('taskId', i);
					method = 'GET';
					endpoint = getTaskStatusPath(taskType, taskId);
				} else {
					throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`, {
						itemIndex: i,
					});
				}

				const requestOptions: IHttpRequestOptions = {
					method,
					url: `${baseUrl}${endpoint}`,
					json: true,
				};

				if (body !== undefined) {
					requestOptions.body = body;
				}

				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'apiPodApi',
					requestOptions,
				)) as IDataObject;

				returnData.push({
					json: response,
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError || error instanceof NodeApiError) {
					throw error;
				}
				if (
					error &&
					typeof error === 'object' &&
					('statusCode' in error || 'httpCode' in error || 'response' in error)
				) {
					throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(
					this.getNode(),
					error instanceof Error ? error.message : String(error),
					{ itemIndex: i },
				);
			}
		}

		return [returnData];
	}
}
