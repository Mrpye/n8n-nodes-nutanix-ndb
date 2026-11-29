const test = require('node:test');
const assert = require('node:assert/strict');
const { NutanixNdbWait } = require('../dist/nodes/NutanixNdb/NutanixNdbWait.node.js');

function context({
	responses = [],
	parameters = [{}],
	credentials,
	signal,
	continueOnFail = false,
}) {
	const requests = [];
	const credentialItems = [];
	const defaults = {
		filters: { operationId: 'op-1' },
		waitInterval: 0.01,
		waitUnit: 'seconds',
		retryCount: 2,
		authentication: 'basic',
	};
	return {
		requests,
		credentialItems,
		getInputData: () => parameters.map(() => ({ json: {} })),
		getNode: () => ({ name: 'Wait', type: 'test', typeVersion: 1 }),
		getNodeParameter: (name, index, fallback) =>
			parameters[index][name] ?? defaults[name] ?? fallback,
		getCredentials: async (type, index) => {
			credentialItems.push({ type, index });
			return (
				credentials?.[index] ?? {
					baseUrl: 'https://ndb.example.com/era/v0.9/',
					username: 'user',
					password: 'password',
				}
			);
		},
		getExecutionCancelSignal: () => signal,
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequest: async (request) => {
				requests.push(request);
				const response = responses.shift();
				if (response instanceof Error) throw response;
				if (response === undefined) throw new Error('Unexpected request');
				return response;
			},
		},
	};
}

const response = (...statuses) => ({
	summary: { totalCount: statuses.length },
	operations: statuses.map((status) => ({ status })),
});

test('sends populated filters and routes a completed response to Pass', async () => {
	const payload = response('5', 5);
	const ctx = context({
		responses: [payload],
		parameters: [
			{
				filters: {
					dbserverId: 'db & one',
					entityId: 'entity',
					entityName: 'a/b',
					entityType: 'ERA_DATABASE',
					operationId: 'op',
				},
				authentication: 'token',
			},
		],
		credentials: [{ baseUrl: 'https://ndb.example.com', authorization: 'Bearer token' }],
	});
	const result = await new NutanixNdbWait().execute.call(ctx);
	assert.deepEqual(ctx.requests[0].qs, {
		'hide-subops': true,
		'dbserver-id': 'db & one',
		'entity-id': 'entity',
		'entity-name': 'a/b',
		'entity-type': 'ERA_DATABASE',
		'operation-id': 'op',
	});
	assert.equal(ctx.requests[0].url, 'https://ndb.example.com/era/v0.9/operations/short-info');
	assert.equal(ctx.requests[0].headers.Authorization, 'Bearer token');
	assert.equal(ctx.requests[0].skipSslCertificateValidation, false);
	assert.deepEqual(result, [
		[
			{
				json: { response: payload, polling: { reason: 'completed', attempts: 1 } },
				pairedItem: { item: 0 },
			},
		],
		[],
	]);
});

test('exposes an opt-in SSL setting and applies it to every polling request', async () => {
	const node = new NutanixNdbWait();
	const setting = node.description.properties.find(
		(property) => property.name === 'ignoreSslIssues',
	);
	assert.equal(setting.isNodeSetting, true);
	assert.equal(setting.default, false);
	const ctx = context({
		responses: [response('2'), response('5'), response('5')],
		parameters: [{ ignoreSslIssues: true }, { ignoreSslIssues: false }],
	});
	await node.execute.call(ctx);
	assert.deepEqual(
		ctx.requests.map((request) => request.skipSslCertificateValidation),
		[true, true, false],
	);
});

test('retries empty and running results and passes only when all are complete', async () => {
	const ctx = context({ responses: [response(), response('5', '2'), response('5', '5')] });
	const [passed, failed] = await new NutanixNdbWait().execute.call(ctx);
	assert.equal(ctx.requests.length, 3);
	assert.equal(passed[0].json.polling.attempts, 3);
	assert.deepEqual(failed, []);
});

test('routes any failed operation and retry exhaustion to Fail', async () => {
	const mixed = context({ responses: [response('2', '4', '5')] });
	const [pass, fail] = await new NutanixNdbWait().execute.call(mixed);
	assert.deepEqual(pass, []);
	assert.equal(fail[0].json.polling.reason, 'operation_failed');
	assert.equal(mixed.requests.length, 1);
	const exhausted = context({
		responses: [response(), response('2')],
		parameters: [{ retryCount: 1 }],
	});
	const result = await new NutanixNdbWait().execute.call(exhausted);
	assert.equal(result[1][0].json.polling.reason, 'retry_count_exhausted');
	assert.equal(result[1][0].json.polling.attempts, 2);
});

test('converts every wait unit to the correct number of milliseconds', async (t) => {
	const delays = [];
	t.mock.method(global, 'setTimeout', (callback, duration) => {
		delays.push(duration);
		queueMicrotask(callback);
		return 0;
	});
	for (const unit of ['seconds', 'minutes', 'hours', 'days']) {
		const ctx = context({
			responses: [response('2'), response('5')],
			parameters: [{ waitInterval: 1, waitUnit: unit }],
		});
		await new NutanixNdbWait().execute.call(ctx);
	}
	assert.deepEqual(delays, [1000, 60_000, 3_600_000, 86_400_000]);
});

test('zero retries polls until completion and different items use their own credentials', async () => {
	const ctx = context({
		responses: [response(), response('2'), response('5'), response('4')],
		parameters: [{ retryCount: 0 }, { authentication: 'token' }],
		credentials: [
			{ baseUrl: 'https://one.example.com', username: 'one', password: 'pass' },
			{ baseUrl: 'https://two.example.com', authorization: 'token' },
		],
	});
	const [pass, fail] = await new NutanixNdbWait().execute.call(ctx);
	assert.equal(pass[0].json.polling.attempts, 3);
	assert.equal(fail[0].pairedItem.item, 1);
	assert.deepEqual(
		ctx.credentialItems.map((item) => item.index),
		[0, 1],
	);
	assert.equal(ctx.requests[0].auth.username, 'one');
	assert.equal(ctx.requests[3].headers.Authorization, 'token');
	assert.equal(ctx.requests[3].url, 'https://two.example.com/era/v0.9/operations/short-info');
});

test('rejects invalid filters, settings, responses and API errors', async () => {
	for (const params of [
		{ filters: {} },
		{ filters: { entityName: '  ' } },
		{ waitInterval: 0 },
		{ waitUnit: 'weeks' },
		{ retryCount: -1 },
		{ retryCount: 1.5 },
	]) {
		const ctx = context({ parameters: [params] });
		await assert.rejects(() => new NutanixNdbWait().execute.call(ctx));
		assert.equal(ctx.requests.length, 0);
	}
	await assert.rejects(
		() => new NutanixNdbWait().execute.call(context({ responses: [{ operations: [{}] }] })),
		/invalid operations response/,
	);
	const badUrl = context({
		credentials: [{ baseUrl: 'https://ndb.example.com/other', username: 'u', password: 'p' }],
	});
	await assert.rejects(() => new NutanixNdbWait().execute.call(badUrl), /NDB URL/);
	const ctx = context({ responses: [new Error('NDB unavailable')], continueOnFail: true });
	const result = await new NutanixNdbWait().execute.call(ctx);
	assert.match(result[1][0].json.error, /NDB unavailable/);
});

test('cancellation interrupts an indefinite wait even with Continue On Fail', async () => {
	const controller = new AbortController();
	const ctx = context({
		responses: [response('2')],
		parameters: [{ retryCount: 0, waitInterval: 5 }],
		signal: controller.signal,
		continueOnFail: true,
	});
	const execution = new NutanixNdbWait().execute.call(ctx);
	setTimeout(() => controller.abort(), 10);
	await assert.rejects(() => execution, /cancel/i);
	assert.equal(ctx.requests.length, 1);
});
