import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { INodeProperties } from 'n8n-workflow';
import { ApiPod } from '../nodes/ApiPod/ApiPod.node';

const rootDir = resolve(__dirname, '..');
const workflowsDir = resolve(rootDir, 'workflows');

interface WorkflowNode {
	id: string;
	name: string;
	type: string;
	typeVersion: number;
	position: [number, number];
	parameters: Record<string, unknown>;
	credentials?: Record<string, { id: string; name: string }>;
}

interface WorkflowDocument {
	name: string;
	nodes: WorkflowNode[];
	connections: Record<
		string,
		{
			main?: Array<Array<{ node: string; type: string; index: number }>>;
		}
	>;
	settings: Record<string, unknown>;
	meta: Record<string, unknown>;
}

function getSchemaByOperation(properties: INodeProperties[]) {
	const operationProp = properties.find((prop) => prop.name === 'operation');
	const operations = (operationProp?.options ?? []).map((opt) =>
		'value' in opt ? String(opt.value) : '',
	);

	const allowed = new Map<string, Map<string, Set<string> | null>>();
	const required = new Map<string, Set<string>>();
	for (const op of operations) {
		const opMap = new Map<string, Set<string> | null>();
		const reqSet = new Set<string>(['operation']);
		opMap.set('operation', null);

		for (const prop of properties) {
			if (prop.name === 'operation') {
				continue;
			}
			const showOps = prop.displayOptions?.show?.operation;
			if (!showOps || showOps.includes(op)) {
				if (prop.required === true) {
					reqSet.add(prop.name);
				}
				if (prop.type === 'collection' && Array.isArray(prop.options)) {
					const subKeys = new Set<string>();
					for (const sub of prop.options) {
						if ('name' in sub && typeof sub.name === 'string') {
							subKeys.add(sub.name);
						}
					}
					opMap.set(prop.name, subKeys);
				} else {
					opMap.set(prop.name, null);
				}
			}
		}
		allowed.set(op, opMap);
		required.set(op, reqSet);
	}
	return { allowed, required };
}

function listRepoTextFiles(dir: string): string[] {
	const ignoredDirs = new Set(['.git', 'node_modules', 'dist', 'coverage']);
	const ignoredFiles = new Set(['pnpm-lock.yaml']);
	const files: string[] = [];

	for (const entry of readdirSync(dir)) {
		if (ignoredDirs.has(entry) || ignoredFiles.has(entry)) {
			continue;
		}
		const fullPath = join(dir, entry);
		const stat = statSync(fullPath);
		if (stat.isDirectory()) {
			files.push(...listRepoTextFiles(fullPath));
		} else {
			files.push(fullPath);
		}
	}
	return files;
}

describe('Workflow templates and repository guardrails', () => {
	const node = new ApiPod();
	const { allowed: allowedParams, required: requiredParams } = getSchemaByOperation(
		node.description.properties,
	);

	it('ships 3 valid n8n workflows whose node parameters match ApiPod.node.ts 100%', () => {
		const files = readdirSync(workflowsDir)
			.filter((file) => file.endsWith('.json'))
			.sort();

		expect(files).toEqual([
			'01-video-generation-webhook-no-polling.json',
			'02-image-to-video-creative-pipeline.json',
			'03-cost-guard-multimodal-batch.json',
		]);

		for (const file of files) {
			const wf = JSON.parse(readFileSync(join(workflowsDir, file), 'utf8')) as WorkflowDocument;

			expect(typeof wf.name).toBe('string');
			expect(wf.name.length).toBeGreaterThan(0);
			expect(Array.isArray(wf.nodes)).toBe(true);
			expect(wf.nodes.length).toBeGreaterThan(0);
			expect(wf.connections).toBeTypeOf('object');
			expect(wf.settings).toBeTypeOf('object');
			expect(wf.meta).toBeTypeOf('object');

			const nodeNames = new Set(wf.nodes.map((n) => n.name));
			expect(nodeNames.size).toBe(wf.nodes.length);

			for (const [sourceName, conn] of Object.entries(wf.connections)) {
				expect(nodeNames.has(sourceName), `${file}: missing source node ${sourceName}`).toBe(true);
				for (const branch of conn.main ?? []) {
					for (const edge of branch) {
						expect(nodeNames.has(edge.node), `${file}: missing target node ${edge.node}`).toBe(
							true,
						);
						expect(edge.type).toBe('main');
					}
				}
			}

			const apiPodNodes = wf.nodes.filter((n) => n.type === 'n8n-nodes-apipod.apiPod');
			expect(apiPodNodes.length, `${file}: expected at least one APIPod node`).toBeGreaterThan(0);

			for (const apiPodNode of apiPodNodes) {
				expect(apiPodNode.typeVersion).toBe(1);
				expect(apiPodNode.credentials?.apiPodApi).toBeDefined();

				const op = String(apiPodNode.parameters.operation ?? '');
				const opSchema = allowedParams.get(op);
				const opRequired = requiredParams.get(op);
				expect(opSchema, `${file} (${apiPodNode.name}): unknown operation "${op}"`).toBeDefined();

				for (const reqKey of opRequired ?? []) {
					expect(
						reqKey in apiPodNode.parameters,
						`${file} (${apiPodNode.name}): missing required parameter "${reqKey}" for operation "${op}"`,
					).toBe(true);
				}

				for (const [paramKey, paramValue] of Object.entries(apiPodNode.parameters)) {
					expect(
						opSchema!.has(paramKey),
						`${file} (${apiPodNode.name}): unexpected parameter "${paramKey}" for operation "${op}"`,
					).toBe(true);

					const subKeys = opSchema!.get(paramKey);
					if (subKeys && paramValue && typeof paramValue === 'object' && !Array.isArray(paramValue)) {
						for (const subKey of Object.keys(paramValue as Record<string, unknown>)) {
							expect(
								subKeys.has(subKey),
								`${file} (${apiPodNode.name}): unexpected nested option "${paramKey}.${subKey}"`,
							).toBe(true);
						}
					}
				}
			}
		}
	});

	it('enforces seed-audio-1.5-t2a quoted dialogue, cancelled terminal exit, and minimal CI permissions', () => {
		const quotedDialoguePattern = /"[^"\s][^"]*"|“[^”\s][^”]*”/;
		const wf03 = JSON.parse(
			readFileSync(join(workflowsDir, '03-cost-guard-multimodal-batch.json'), 'utf8'),
		) as WorkflowDocument;
		const batchCodeNode = wf03.nodes.find((n) => n.name === 'Prepare Multimodal Batch');
		expect(batchCodeNode).toBeDefined();

		const batchItems = new Function(String(batchCodeNode!.parameters.jsCode))() as Array<{
			json: { model: string; prompt?: string };
		}>;
		const t2aItems = batchItems.filter((item) => item.json.model === 'seed-audio-1.5-t2a');
		expect(t2aItems.length).toBeGreaterThan(0);
		for (const item of t2aItems) {
			expect(
				quotedDialoguePattern.test(item.json.prompt ?? ''),
				'seed-audio-1.5-t2a prompt must contain quoted spoken dialogue',
			).toBe(true);
		}

		const wf02 = JSON.parse(
			readFileSync(join(workflowsDir, '02-image-to-video-creative-pipeline.json'), 'utf8'),
		) as WorkflowDocument;
		for (const guardName of ['Image Failed or Cancelled?', 'Video Failed or Cancelled?']) {
			const guardNode = wf02.nodes.find((n) => n.name === guardName);
			expect(guardNode, `Missing terminal guard node ${guardName}`).toBeDefined();
			const condBlock = guardNode!.parameters.conditions as {
				combinator: string;
				conditions: Array<{ rightValue: string }>;
			};
			expect(condBlock.combinator).toBe('or');
			const statuses = condBlock.conditions.map((c) => c.rightValue);
			expect(statuses).toContain('failed');
			expect(statuses).toContain('cancelled');
		}

		const ciYaml = readFileSync(resolve(rootDir, '.github/workflows/ci.yml'), 'utf8');
		expect(ciYaml).toMatch(/^permissions:\s*\n\s+contents:\s*read/m);

		for (const srcRel of [
			'credentials/ApiPodApi.credentials.ts',
			'nodes/ApiPod/ApiPod.node.ts',
			'nodes/ApiPod/helpers.ts',
		]) {
			const src = readFileSync(resolve(rootDir, srcRel), 'utf8');
			expect(src, `${srcRel} must not throw raw Error`).not.toMatch(/throw\s+new\s+Error\s*\(/);
		}
	});

	it('enforces zero forbidden brand mentions and zero hardcoded USD price tags across the repo', () => {
		const forbiddenBrand = new RegExp(['so', 'ra'].join(''), 'i');
		const hardcodedUsdPrice = /\$\s*\d+(?:\.\d+)?/;

		for (const filePath of listRepoTextFiles(rootDir)) {
			const relPath = relative(rootDir, filePath);
			const content = readFileSync(filePath, 'utf8');

			expect(forbiddenBrand.test(content), `Forbidden term found in ${relPath}`).toBe(false);
			expect(hardcodedUsdPrice.test(content), `Hardcoded USD price found in ${relPath}`).toBe(
				false,
			);
		}
	});
});
