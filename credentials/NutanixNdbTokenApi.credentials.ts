import type {
	IAuthenticateGeneric,
	ICredentialType,
	INodeProperties,
	ICredentialTestRequest,
} from 'n8n-workflow';

export class NutanixNdbTokenApi implements ICredentialType {
	name = 'nutanixNdbTokenApi';
	displayName = 'Nutanix NDB Token API';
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
		{
			displayName: 'Authorization Header',
			name: 'authorization',
			type: 'string',
			//typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Complete Authorization header value, including any required prefix',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '={{$credentials.authorization}}' } },
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/user',
		},
	};
}
