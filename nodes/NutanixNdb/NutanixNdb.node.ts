import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INodeProperties,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import definitions from './operations.json';
import { userDescription } from './resources/user';
import { companyDescription } from './resources/company';
type Parameter = {
	name: string;
	in: string;
	required: boolean;
	type: string;
	description: string;
};

type Operation = {
	resource: string;
	id: string;
	name: string;
	method: string;
	path: string;
	parameters: Parameter[];
	body: { required: boolean; schema: string; type: string } | null;
};

const operations: Operation[] = definitions;
const resources = [
	{ name: 'Alert', value: 'alert' },
	{ name: 'Clone', value: 'clone' },
	{ name: 'Cluster', value: 'cluster' },
	{ name: 'Database', value: 'database' },
	{ name: 'Database Server', value: 'databaseServer' },
	{ name: 'Database Server Physical Cluster', value: 'databaseServerPhysicalCluster' },
	{ name: 'NDB Resource', value: 'ndbResource' },
	{ name: 'Operation', value: 'operation' },
	{ name: 'Profile', value: 'profile' },
	{ name: 'SLA', value: 'sla' },
	{ name: 'Snapshot', value: 'snapshot' },
	{ name: 'Tag', value: 'tag' },
	{ name: 'Time Machine', value: 'timeMachine' },
];

function label(name: string): string {
	return name.replace(/[-_]/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function fieldName(parameter: Parameter): string {
	return `${parameter.in}_${parameter.name}`;
}

function parameterField(parameter: Parameter): INodeProperties {
	const base = {
		displayName: label(parameter.name),
		name: fieldName(parameter),
		description: parameter.description || `${label(parameter.name)} (${parameter.in} parameter)`,
		required: parameter.required,
	};
	if (parameter.type === 'boolean') return { ...base, type: 'boolean', default: false };
	if (parameter.type === 'integer' || parameter.type === 'number') {
		return { ...base, type: 'number', default: 0 };
	}
	return { ...base, type: 'string', default: '' };
}

function isRecord(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function createRequest(operation: Operation) {
	return async function (this: IExecuteSingleFunctions, request: IHttpRequestOptions): Promise<IHttpRequestOptions> {
		const base =new URL(request.baseURL ?? '');
		const basePath = base.pathname.replace(/\/+$/, '');
		if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || !['', '/era/v0.9'].includes(basePath)) {
			throw new NodeOperationError(this.getNode(), 'NDB URL must be an HTTP(S) server URL, optionally ending in /era/v0.9, without query parameters or credentials');
		}
		request.baseURL = base.origin;

		let url = `/era/v0.9${operation.path}`;
		const filters: unknown = this.getNodeParameter('filters', {});
		if (!isRecord(filters)) throw new NodeOperationError(this.getNode(), 'Filters must be an object');
		for (const parameter of operation.parameters) {
			const name = fieldName(parameter);
			const value = parameter.required ? this.getNodeParameter(name) : filters[name];
			if (parameter.required && (value === undefined || value === null || value === '')) {
				throw new NodeOperationError(this.getNode(), `${label(parameter.name)} is required`);
			}
			if (value === undefined || value === null) continue;
			if (parameter.in === 'path') {
				const segment = String(value);
				if (segment === '.' || segment === '..') {
					throw new NodeOperationError(this.getNode(), `${label(parameter.name)} is not a valid path segment`);
				}
				url = url.replace(`{${parameter.name}}`, encodeURIComponent(segment));
			} else if (parameter.in === 'query') {
				request.qs = { ...request.qs, [parameter.name]: value };
			} else {
				request.headers = { ...request.headers, [parameter.name]: value };
			}
		}
		request.url = url;
		delete request.body;
		if (operation.body) {
			const body = this.getNodeParameter('body', '');
			if (body === '') {
				if (operation.body.required) throw new NodeOperationError(this.getNode(), 'A JSON request body is required');
			} else {
				let parsed: unknown = body;
				if (typeof body === 'string') {
					try {
						parsed = JSON.parse(body);
					} catch (error) {
						throw new NodeOperationError(this.getNode(), 'Request body must be valid JSON', {
							description: error instanceof Error ? error.message : String(error),
						});
					}
				}
				if (operation.body.type === 'array') {
					if (!Array.isArray(parsed)) {
						throw new NodeOperationError(this.getNode(), 'Request body must be a JSON array');
					}
					request.body = parsed;
				} else {
					if (!isRecord(parsed)) {
						throw new NodeOperationError(this.getNode(), 'Request body must be a JSON object');
					}
					request.body = parsed;
				}
			}
		}
		return request;
	};
}

function operationProperties(resource: string): INodeProperties[] {
	const matching = operations.filter((operation) => operation.resource === resource);
	const options: INodePropertyOptions[] = matching.map((operation) => ({
		name: operation.name,
		value: operation.id,
		action: operation.name,
		description: `${operation.method} ${operation.path}`,
		routing: {
			request: { method: operation.method as IHttpRequestMethods, url: `/era/v0.9${operation.path}` },
			send: { preSend: [createRequest(operation)] },
		},
	})).sort((a, b) => a.name.localeCompare(b.name));
	const defaultOperation = options[0].value;
	const fields: INodeProperties[] = [{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [resource] } },
		options,
		default: defaultOperation,
	}];
	for (const operation of matching) {
		const show = { resource: [resource], operation: [operation.id] };
		for (const parameter of operation.parameters.filter((p) => p.required)) {
			fields.push({ ...parameterField(parameter), displayOptions: { show } });
		}
		const optional = operation.parameters.filter((p) => !p.required);
		if (optional.length) {
			fields.push({
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: { show },
				options: optional.map(parameterField).sort((a, b) => a.displayName.localeCompare(b.displayName)),
			});
		}
		if (operation.body) {
			fields.push({
				displayName: 'JSON Body',
				name: 'body',
				type: 'json',
				default: '',
				required: operation.body.required,
				description: operation.body.schema
					? operation.body.type === 'array'
						? `JSON array request body containing items matching the ${operation.body.schema} schema in the API definition`
						: `JSON request body matching the ${operation.body.schema} schema in the API definition`
					: 'JSON request body matching the API definition',
				displayOptions: { show },
			});
		}
	}
	return fields;
}

// The node includes destructive operations and is not exposed as an AI tool.
// eslint-disable-next-line @n8n/community-nodes/node-usable-as-tool
export class NutanixNdb implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nutanix NDB',
		name: 'nutanixNdb',
		icon: { light: 'file:nutanix-ndb.svg', dark: 'file:nutanix-ndb.dark.svg' },
		group: ['transform'],
		version: 1,
		description: 'Manage Nutanix Database Service resources',
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		defaults: { name: 'Nutanix NDB' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{ name: 'nutanixNdbBasicApi', required: true, displayOptions: { show: { authentication: ['basic'] } } },
			{ name: 'nutanixNdbTokenApi', required: true, displayOptions: { show: { authentication: ['token'] } } },
		],
		requestDefaults: {
			baseURL: '={{$credentials.baseUrl}}',
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
			json: true,
		},
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				options: [{ name: 'Basic Auth', value: 'basic' }, { name: 'API Token', value: 'token' }],
				default: 'basic',
			},
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: resources,
				default: 'database',
			},
			...resources.flatMap((resource) => operationProperties(resource.value)),
			{
				displayName: 'Options',
				name: 'requestOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [],
			},
			...userDescription,
			...companyDescription,
			
		],
	};
}
