import type { IDataObject } from 'n8n-workflow';

export type TaskType = 'audio' | 'image' | 'video';

export function toTrimmedString(raw: unknown): string {
	return String(raw ?? '').trim();
}

export function normalizeBaseUrl(rawBaseUrl: unknown): string {
	const trimmed = toTrimmedString(rawBaseUrl);
	if (!trimmed) {
		return 'https://api.apipod.ai';
	}
	return trimmed.replace(/\/+$/, '');
}

export function parseCsvUrls(raw: unknown): string[] {
	if (Array.isArray(raw)) {
		return raw
			.map((entry) => toTrimmedString(entry))
			.filter((entry) => entry.length > 0);
	}
	if (raw === null || raw === undefined) {
		return [];
	}
	if (typeof raw !== 'string') {
		const single = toTrimmedString(raw);
		return single.length > 0 ? [single] : [];
	}
	return raw
		.split(/[\n,]/)
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

export function parseJsonObject(raw: unknown, fieldName: string): IDataObject {
	if (raw === undefined || raw === null || raw === '') {
		return {};
	}
	if (typeof raw === 'object') {
		if (Array.isArray(raw)) {
			throw new Error(`${fieldName} must be a JSON object, not an array`);
		}
		return raw as IDataObject;
	}
	if (typeof raw !== 'string') {
		throw new Error(`${fieldName} must be a valid JSON object`);
	}
	const trimmed = raw.trim();
	if (!trimmed) {
		return {};
	}
	let parsed: unknown;
	try {
		parsed = JSON.parse(trimmed);
	} catch (error) {
		throw new Error(
			`${fieldName} must be valid JSON: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
	if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
		throw new Error(`${fieldName} must be a JSON object`);
	}
	return parsed as IDataObject;
}

export function normalizeDimensions(raw: unknown): Record<string, string> {
	const obj = parseJsonObject(raw, 'Dimensions');
	const normalized: Record<string, string> = {};
	for (const [key, value] of Object.entries(obj)) {
		const trimmedKey = key.trim();
		if (!trimmedKey || value === undefined || value === null) {
			continue;
		}
		const stringValue = toTrimmedString(value);
		if (stringValue.length > 0) {
			normalized[trimmedKey] = stringValue;
		}
	}
	return normalized;
}

export function setIfNonEmpty(target: IDataObject, key: string, value: unknown): void {
	if (value === null || value === undefined) {
		return;
	}
	if (typeof value === 'string' || typeof value === 'number') {
		const trimmed = toTrimmedString(value);
		if (trimmed.length > 0) {
			target[key] = trimmed;
		}
	}
}

export function setIfNumber(target: IDataObject, key: string, value: unknown): void {
	if (typeof value === 'number' && Number.isFinite(value)) {
		target[key] = value;
	}
}

export function setIfBoolean(target: IDataObject, key: string, value: unknown): void {
	if (typeof value === 'boolean') {
		target[key] = value;
	}
}

export function getTaskStatusPath(taskType: TaskType, taskId: unknown): string {
	const trimmedId = toTrimmedString(taskId);
	if (!trimmedId) {
		throw new Error('Task ID is required');
	}
	const encodedId = encodeURIComponent(trimmedId);
	switch (taskType) {
		case 'audio':
			return `/v1/audio/status/${encodedId}`;
		case 'image':
			return `/v1/images/status/${encodedId}`;
		case 'video':
			return `/v1/videos/status/${encodedId}`;
		default:
			throw new Error(`Unsupported task type: ${String(taskType)}`);
	}
}
