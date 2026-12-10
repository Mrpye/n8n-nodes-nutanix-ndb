import type { IAuthenticateGeneric, ICredentialType, INodeProperties ,ICredentialTestRequest} from 'n8n-workflow';

export class NutanixNdbBasicApi implements ICredentialType {
	name = 'nutanixNdbBasicApi';
	displayName = 'Nutanix NDB Basic API';
	icon = 'node:nutanixNdb' as const;
	documentationUrl = 'https://www.nutanix.dev/api-reference/ndb/';
	properties: INodeProperties[] = [
		{
			displayName: 'NDB URL',
			name: 'baseUrl',
			type: 'string',
			default: '',
			placeholder: 'https://10.10.16.87/era/v0.9',
			required: true,
			description: 'NDB server URL, with or without the /era/v0.9 API path',
		},
		{ displayName: 'Username', name: 'username', type: 'string', default: '', required: true },
		{
			displayName: 'Password',
			name: 'password',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			auth: {
				username: '={{$credentials.username}}',
				password: '={{$credentials.password}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/user',
		},
	};
}
