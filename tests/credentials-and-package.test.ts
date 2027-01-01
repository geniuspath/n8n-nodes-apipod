import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NodeConnectionTypes } from 'n8n-workflow';
import { ApiPodApi } from '../credentials/ApiPodApi.credentials';
import { ApiPod } from '../nodes/ApiPod/ApiPod.node';

const rootDir = resolve(__dirname, '..');

describe('Credentials, node metadata, and package manifest', () => {
	it('configures ApiPodApi credential with themed icons, Bearer auth, and GET /v1/account/status test probe', () => {
		const cred = new ApiPodApi();
		expect(cred.name).toBe('apiPodApi');
		expect(cred.displayName).toBe('APIPod API');
		expect(cred.icon).toEqual({
			light: 'file:apipod.svg',
			dark: 'file:apipod.dark.svg',
		});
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

	it('defines valid ApiPod node metadata, usableAsTool, NodeConnectionTypes.Main, codex Root Nodes, and themed SVG icons in source and dist', () => {
		const node = new ApiPod();
		expect(node.description.name).toBe('apiPod');
		expect(node.description.displayName).toBe('APIPod');
		expect(node.description.icon).toEqual({
			light: 'file:apipod.svg',
			dark: 'file:apipod.dark.svg',
		});
		expect(node.description.usableAsTool).toBe(true);
		expect(node.description.inputs).toEqual([NodeConnectionTypes.Main]);
		expect(node.description.outputs).toEqual([NodeConnectionTypes.Main]);
		expect(node.description.credentials).toEqual([{ name: 'apiPodApi', required: true }]);

		const codex = JSON.parse(
			readFileSync(resolve(rootDir, 'nodes/ApiPod/ApiPod.node.json'), 'utf8'),
		) as {
			node: string;
			categories: string[];
			subcategories: { AI?: string[] };
		};
		expect(codex.node).toBe('n8n-nodes-apipod.apiPod');
		expect(codex.categories).toContain('AI');
		expect(codex.subcategories.AI).toContain('Root Nodes');

		const sourceSvgs = [
			'credentials/apipod.svg',
			'credentials/apipod.dark.svg',
			'nodes/ApiPod/apipod.svg',
			'nodes/ApiPod/apipod.dark.svg',
		];
		for (const relPath of sourceSvgs) {
			const fullPath = resolve(rootDir, relPath);
			expect(existsSync(fullPath), `Missing icon asset ${relPath}`).toBe(true);
			const svg = readFileSync(fullPath, 'utf8');
			expect(svg).toContain('<svg');
			expect(svg).toContain('viewBox="0 0 512 512"');
			expect(svg).not.toContain('<script');
		}

		if (!existsSync(resolve(rootDir, 'dist/nodes/ApiPod/ApiPod.node.js'))) {
			execFileSync(process.execPath, [resolve(rootDir, 'scripts/build.mjs')], {
				cwd: rootDir,
				stdio: 'pipe',
			});
		}

		const distAssets = [
			'dist/credentials/ApiPodApi.credentials.js',
			'dist/credentials/apipod.svg',
			'dist/credentials/apipod.dark.svg',
			'dist/nodes/ApiPod/ApiPod.node.js',
			'dist/nodes/ApiPod/ApiPod.node.json',
			'dist/nodes/ApiPod/apipod.svg',
			'dist/nodes/ApiPod/apipod.dark.svg',
		];
		for (const relPath of distAssets) {
			expect(existsSync(resolve(rootDir, relPath)), `Missing built artifact ${relPath}`).toBe(true);
		}
	});

	it('enforces n8n community package manifest, wildcard peerDependency, official maintainer email, and CHANGELOG parity', () => {
		const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8')) as {
			name: string;
			version: string;
			license: string;
			homepage: string;
			author: { name: string; email: string; url: string };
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
		expect(pkg.version).toBe('0.1.3');
		expect(pkg.license).toBe('MIT');
		expect(pkg.homepage).toBe('https://www.apipod.ai/agent');
		expect(pkg.author.email).toBe('api@apipod.ai');
		expect(pkg.keywords).toContain('n8n-community-node-package');
		expect(pkg.files).toEqual(['dist', 'workflows']);
		expect(pkg.dependencies).toBeUndefined();
		expect(pkg.peerDependencies).toEqual({ 'n8n-workflow': '*' });
		expect(pkg.n8n).toEqual({
			n8nNodesApiVersion: 1,
			credentials: ['dist/credentials/ApiPodApi.credentials.js'],
			nodes: ['dist/nodes/ApiPod/ApiPod.node.js'],
		});

		const changelog = readFileSync(resolve(rootDir, 'CHANGELOG.md'), 'utf8');
		expect(changelog).toContain(`## [${pkg.version}]`);
	});
});
