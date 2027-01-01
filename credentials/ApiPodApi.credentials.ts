import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class ApiPodApi implements ICredentialType {
	name = 'apiPodApi';

	displayName = 'APIPod API';

	icon: Icon = {
		light: 'file:apipod.svg',
		dark: 'file:apipod.dark.svg',
	};

	documentationUrl = 'https://www.apipod.ai/agent';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description: 'Your APIPod API key (sent as Authorization: Bearer token)',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.apipod.ai',
			required: true,
			placeholder: 'e.g. https://api.apipod.ai',
			description: 'Base URL for the APIPod API without a trailing slash',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{ ($credentials.baseUrl || "https://api.apipod.ai").trim().replace(/\\/+$/, "") }}',
			url: '/v1/account/status',
			method: 'GET',
		},
	};
}
