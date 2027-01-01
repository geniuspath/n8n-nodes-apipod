import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApiPodApi } from '../credentials/ApiPodApi.credentials';
import { ApiPod } from '../nodes/ApiPod/ApiPod.node';

const rootDir = resolve(__dirname, '..');

describe('Credentials, node metadata, and package manifest', () => {
	it('configures ApiPodApi credential with Bearer auth and GET /v1/account/status test probe', () => {
		const cred = new ApiPodApi();
		expect(cred.name).toBe('apiPodApi');
		expect(cred.displayName).toBe('APIPod API');
		expect(cred.documentationUrl).toBe('https://www.apipod.ai/agent');

		const apiKeyProp = cred.properties.find((prop) => prop.name === 'apiKey');
		const baseUrlProp = cred.properties.find((prop) => prop.name === 'baseUrl');
		expect(apiKeyProp?.typeOptions).toEqual({ password: true });
		expect(apiKeyProp?.required).toBe(true);
		expect(baseUrlProp?.default).toBe('https://api.apipod.ai');

		expect(cred.authenticate).toEqual({
			type: 'generic',
			properties: {
				headers: {
					Authorization: '=Bearer {{$credentials.apiKey}}',
				},
			},
		});
		expect(cred.test).toEqual({
			request: {
				baseURL: '={{ ($credentials.baseUrl || "https://api.apipod.ai").trim().replace(/\\/+$/, "") }}',
				url: '/v1/account/status',
				method: 'GET',
			},
		});
	});

	it('defines valid ApiPod node metadata, codex JSON, and SVG icon', () => {
		const node = new ApiPod();
		expect(node.description.name).toBe('apiPod');
		expect(node.description.displayName).toBe('APIPod');
		expect(node.description.icon).toBe('file:apipod.svg');
		expect(node.description.inputs).toEqual(['main']);
		expect(node.description.outputs).toEqual(['main']);
		expect(node.description.credentials).toEqual([{ name: 'apiPodApi', required: true }]);

		const codex = JSON.parse(
			readFileSync(resolve(rootDir, 'nodes/ApiPod/ApiPod.node.json'), 'utf8'),
		) as Record<string, unknown>;
		expect(codex.node).toBe('n8n-nodes-apipod.apiPod');
		expect(codex.categories).toContain('AI');

		const svg = readFileSync(resolve(rootDir, 'nodes/ApiPod/apipod.svg'), 'utf8');
		expect(svg).toContain('<svg');
		expect(svg).toContain('viewBox="0 0 512 512"');
		expect(svg).not.toContain('<script');
	});

	it('enforces n8n community package manifest with zero runtime dependencies', () => {
		const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as {
			name: string;
			version: string;
			license: string;
			homepage: string;
			keywords: string[];
			files: string[];
			dependencies?: Record<string, string>;
			peerDependencies?: Record<string, string>;
			n8n: {
				n8nNodesApiVersion: number;
				credentials: string[];
				nodes: string[];
			};
		};

		expect(pkg.name).toBe('n8n-nodes-apipod');
		expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
		expect(pkg.license).toBe('MIT');
		expect(pkg.homepage).toBe('https://www.apipod.ai/agent');
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.files).toEqual(['dist', 'workflows']);
		expect(pkg.dependencies).toBeUndefined();
		expect(pkg.peerDependencies?.['n8n-workflow']).toBeTruthy();
		expect(pkg.n8n).toEqual({
			n8nNodesApiVersion: 1,
			credentials: ['dist/credentials/ApiPodApi.credentials.js'],
			nodes: ['dist/nodes/ApiPod/ApiPod.node.js'],
		});
	});
});
