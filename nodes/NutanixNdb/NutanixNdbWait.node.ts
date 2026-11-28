import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	sleepUnlessExecutionCancelled,
} from 'n8n-workflow';
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { getNdbOrigin } from './NdbUrl';
const filters = [
	{ displayName: 'Database Server ID', name: 'dbserverId', query: 'dbserver-id' },
	{ displayName: 'Entity ID', name: 'entityId', query: 'entity-id' },
	{ displayName: 'Entity Name', name: 'entityName', query: 'entity-name' },
	{ displayName: 'Entity Type', name: 'entityType', query: 'entity-type' },
	{ displayName: 'Operation ID', name: 'operationId', query: 'operation-id' },
];

const filterProperties: INodeProperties[] = filters.map(({ displayName, name }) => ({
	displayName,
	name,
	type: 'string',
	default: '',
}));

const unitMilliseconds: Record<string, number> = {
	seconds: 1000,
	minutes: 60_000,
	hours: 3_600_000,
	days: 86_400_000,
};

function isRecord(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function wait(context: IExecuteFunctions, milliseconds: number): Promise<void> {
	let remaining = milliseconds;
	while (remaining > 0) {
		const duration = Math.min(remaining, 2_147_483_647);
		await sleepUnlessExecutionCancelled(context, duration);
		remaining -= duration;
	}
}

// Polling can be indefinite and should not be exposed as an AI tool.
// eslint-disable-next-line @n8n/community-nodes/node-usable-as-tool
export class NutanixNdbWait implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nutanix NDB Wait for Operations',
		name: 'nutanixNdbWait',
		icon: { light: 'file:nutanix-ndb.svg', dark: 'file:nutanix-ndb.dark.svg' },
		group: ['transform'],
		version: 1,
		description: 'Wait for Nutanix Database Service operations to finish',
		subtitle: 'Wait for operations',
		codex: { categories: ['Data & Storage'] },
		defaults: { name: 'Nutanix NDB Wait for Operations' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main, NodeConnectionTypes.Main],
		outputNames: ['Pass', 'Fail'],
		credentials: [
			{
				name: 'nutanixNdbBasicApi',
				required: true,
				displayOptions: { show: { authentication: ['basic'] } },
			},
			{
				name: 'nutanixNdbTokenApi',
				required: true,
				displayOptions: { show: { authentication: ['token'] } },
			},
		],
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				options: [
					{ name: 'Basic Auth', value: 'basic' },
					{ name: 'API Token', value: 'token' },
				],
				default: 'basic',
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				description: 'At least one filter is required',
				options: filterProperties,
			},
			{
				displayName: 'Wait Interval',
				name: 'waitInterval',
				type: 'number',
				typeOptions: { minValue: 0.001, numberPrecision: 3 },
				default: 10,
				description: 'Time to wait between requests',
			},
			{
				displayName: 'Wait Unit',
				name: 'waitUnit',
				type: 'options',
				options: [
					{ name: 'Seconds', value: 'seconds' },
					{ name: 'Minutes', value: 'minutes' },
					{ name: 'Hours', value: 'hours' },
					{ name: 'Days', value: 'days' },
				],
				default: 'seconds',
			},
			{
				displayName: 'Retry Count',
				name: 'retryCount',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 0 },
				default: 10,
				description: 'Number of retries after the first request; 0 retries indefinitely',
			},
			{
				displayName: 'Ignore SSL Issues (Insecure)',
				name: 'ignoreSslIssues',
				type: 'boolean',
				isNodeSetting: true,
				default: false,
				description: 'Whether to disable TLS certificate validation for NDB requests',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const passed: INodeExecutionData[] = [];
		const failed: INodeExecutionData[] = [];
		const signal = this.getExecutionCancelSignal?.();

		for (let i = 0; i < items.length; i++) {
			try {
				const selected: unknown = this.getNodeParameter('filters', i, {});
				if (!isRecord(selected))
					throw new NodeOperationError(this.getNode(), 'Filters must be an object', {
						itemIndex: i,
					});
				const qs: IDataObject = { 'hide-subops': true };
				for (const filter of filters) {
					const value = selected[filter.name];
					if (value === undefined || value === '') continue;
					if (typeof value !== 'string')
						throw new NodeOperationError(this.getNode(), `${filter.displayName} must be a string`, {
							itemIndex: i,
						});
					if (value.trim()) qs[filter.query] = value.trim();
				}
				if (Object.keys(qs).length === 1)
					throw new NodeOperationError(this.getNode(), 'At least one filter must be populated', {
						itemIndex: i,
					});

				const interval = this.getNodeParameter('waitInterval', i) as number;
				const unit = this.getNodeParameter('waitUnit', i) as string;
				const retries = this.getNodeParameter('retryCount', i) as number;
				const delay = interval * unitMilliseconds[unit];
				if (!Number.isFinite(delay) || delay < 1 || delay > Number.MAX_SAFE_INTEGER) {
					throw new NodeOperationError(
						this.getNode(),
						'Wait interval and unit must specify a valid duration of at least one millisecond',
						{ itemIndex: i },
					);
				}
				if (!Number.isSafeInteger(retries) || retries < 0)
					throw new NodeOperationError(
						this.getNode(),
						'Retry count must be a non-negative integer',
						{ itemIndex: i },
					);
				const authentication = this.getNodeParameter('authentication', i) as string;
				if (!['basic', 'token'].includes(authentication))
					throw new NodeOperationError(this.getNode(), 'Invalid authentication method', {
						itemIndex: i,
					});
				const credentialType =
					authentication === 'basic' ? 'nutanixNdbBasicApi' : 'nutanixNdbTokenApi';
				const credentials = await this.getCredentials(credentialType, i);
				if (typeof credentials.baseUrl !== 'string')
					throw new NodeOperationError(this.getNode(), 'NDB URL must be a string', {
						itemIndex: i,
					});
				const ignoreSslIssues = this.getNodeParameter('ignoreSslIssues', i, false);
				if (typeof ignoreSslIssues !== 'boolean')
					throw new NodeOperationError(this.getNode(), 'Ignore SSL Issues must be a boolean', {
						itemIndex: i,
					});
				const request: IHttpRequestOptions = {
					method: 'GET',
					url: `${getNdbOrigin(credentials.baseUrl, this.getNode())}/era/v0.9/operations/short-info`,
					qs,
					headers: { Accept: 'application/json' },
					json: true,
					abortSignal: signal,
					skipSslCertificateValidation: ignoreSslIssues,
				};
				if (authentication === 'basic') {
					if (typeof credentials.username !== 'string' || typeof credentials.password !== 'string')
						throw new NodeOperationError(
							this.getNode(),
							'Basic authentication requires a username and password',
							{ itemIndex: i },
						);
					request.auth = { username: credentials.username, password: credentials.password };
				} else {
					if (typeof credentials.authorization !== 'string')
						throw new NodeOperationError(
							this.getNode(),
							'API token authentication requires an Authorization header',
							{ itemIndex: i },
						);
					request.headers = { ...request.headers, Authorization: credentials.authorization };
				}

				let attempts = 0;
				for (;;) {
					let response: unknown;
					try {
						// Credentials are resolved per input item for expression-based credentials.
						// eslint-disable-next-line @n8n/community-nodes/no-http-request-with-manual-auth
						response = await this.helpers.httpRequest(request);
					} catch (error) {
						if (error instanceof NodeApiError) {
							// Preserve the HTTP error details supplied by n8n.
							// eslint-disable-next-line @n8n/community-nodes/require-node-api-error
							throw error;
						}
						throw new NodeApiError(
							this.getNode(),
							{ message: error instanceof Error ? error.message : String(error) },
							{ itemIndex: i },
						);
					}
					attempts++;
					if (!isRecord(response) || !Array.isArray(response.operations)) {
						throw new NodeOperationError(
							this.getNode(),
							'NDB returned an invalid operations response',
							{ itemIndex: i },
						);
					}
					const operations: unknown[] = response.operations;
					if (
						!operations.every(
							(operation) =>
								isRecord(operation) &&
								(typeof operation.status === 'string' || typeof operation.status === 'number'),
						)
					) {
						throw new NodeOperationError(
							this.getNode(),
							'NDB returned an invalid operations response',
							{ itemIndex: i },
						);
					}
					const statuses = operations.map((operation) =>
						isRecord(operation) ? String(operation.status) : '',
					);
					const hasFailed = statuses.includes('4');
					const complete =
						statuses.length > 0 && statuses.every((status: string) => status === '5');
					const exhausted = retries !== 0 && attempts > retries;
					if (hasFailed || complete || exhausted) {
						const reason = hasFailed
							? 'operation_failed'
							: complete
								? 'completed'
								: 'retry_count_exhausted';
						(hasFailed || !complete ? failed : passed).push({
							json: { response, polling: { reason, attempts } },
							pairedItem: { item: i },
						});
						break;
					}
					await wait(this, delay);
				}
			} catch (error) {
				if (signal?.aborted || !this.continueOnFail()) {
					if (error instanceof NodeOperationError || error instanceof NodeApiError) {
						// Preserve n8n error details and item association.
						// eslint-disable-next-line @n8n/community-nodes/require-node-api-error
						throw error;
					}
					throw new NodeOperationError(
						this.getNode(),
						error instanceof Error ? error : String(error),
						{ itemIndex: i },
					);
				}
				failed.push({
					json: { error: error instanceof Error ? error.message : String(error) },
					pairedItem: { item: i },
				});
			}
		}
		return [passed, failed];
	}
}
