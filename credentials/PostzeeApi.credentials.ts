import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

import { version as PACKAGE_VERSION } from '../package.json';

export class PostzeeApi implements ICredentialType {
	name = 'postzeeApi';

	displayName = 'Postzee API';

	icon = { light: 'file:postzee.svg', dark: 'file:postzee.svg' } as const;

	documentationUrl = 'https://docs.postzee.app/integrations/n8n/setup';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your Postzee API key. Find it in Postzee under Settings > API & MCP (https://postzee.app).',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.postzee.app/public/v1',
			url: '/is-connected',
			method: 'GET',
			headers: { 'x-postzee-client': `n8n-nodes-postzee/${PACKAGE_VERSION}` },
		},
		rules: [
			{
				type: 'responseCode',
				properties: {
					value: 401,
					message:
						'Postzee rejected the key, or the team has no active subscription. Check the key under Settings > API & MCP.',
				},
			},
		],
	};
}
