import { describe, it } from 'vitest';
import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { Postzee } from '../nodes/Postzee/Postzee.node';
import { PostzeeApi } from '../credentials/PostzeeApi.credentials';
import { assert, fail, fakeContext, fakeNode, ok } from './helpers';

const node = new Postzee();
const description = node.description;

function versionOf(property: INodeProperties): number[] {
	return (property.displayOptions?.show?.['@version'] as number[]) ?? [];
}

describe('node description', () => {
	it('is versioned with version 2 as default', () => {
		assert.deepEqual(description.version, [1, 2]);
		assert.equal(description.defaultVersion, 2);
		assert.equal(description.name, 'postzee');
		assert.equal(description.usableAsTool, true);
	});

	it('uses an SVG icon for both themes', () => {
		const icon = description.icon as { light: string; dark: string };
		for (const path of [icon.light, icon.dark]) {
			assert.match(path, /^file:.+\.svg$/);
		}
	});

	it('shows every parameter for exactly one version', () => {
		for (const property of description.properties) {
			const versions = versionOf(property);
			assert.equal(versions.length, 1, `${property.name} has versions ${JSON.stringify(versions)}`);
		}
	});

	it('keeps version 1 parameters as they were', () => {
		const v1 = description.properties.filter((p) => versionOf(p)[0] === 1);
		const operation = v1.find((p) => p.name === 'operation');
		const values = (operation?.options as Array<{ value: string }>).map((o) => o.value).sort();
		assert.deepEqual(values, [
			'createPost',
			'deletePost',
			'generateHeygenVideo',
			'generateMedia',
			'generateVideo',
			'getIntegrations',
			'getPosts',
			'getTrialResults',
			'jobStatus',
			'uploadFile',
		]);
		assert.ok(v1.find((p) => p.name === 'contentItems'));
	});

	it('has an operation for every resource of version 2', () => {
		const v2 = description.properties.filter((p) => versionOf(p)[0] === 2);
		const resource = v2.find((p) => p.name === 'resource');
		const resources = (resource?.options as Array<{ value: string }>).map((o) => o.value);
		for (const value of resources) {
			const operations = v2.find(
				(p) =>
					p.name === 'operation' && (p.displayOptions?.show?.resource as string[])?.includes(value),
			);
			assert.ok(operations, `missing operations for ${value}`);
		}
	});

	it('only references loadOptions methods that exist', () => {
		const methods = Object.keys(node.methods.loadOptions);
		const walk = (properties: INodeProperties[]) => {
			for (const property of properties) {
				const method = property.typeOptions?.loadOptionsMethod;
				if (method) assert.ok(methods.includes(method), `unknown loadOptions method ${method}`);
				if (Array.isArray(property.options)) {
					walk(property.options.filter((o) => 'type' in o) as INodeProperties[]);
				}
			}
		};
		walk(description.properties);
	});
});

describe('credential', () => {
	it('sends the key in the Authorization header and tests a read-only endpoint', () => {
		const credential = new PostzeeApi();
		assert.equal(credential.name, 'postzeeApi');
		assert.equal(
			(credential.authenticate.properties.headers as IDataObject).Authorization,
			'={{$credentials.apiKey}}',
		);
		assert.equal(credential.test.request.baseURL, 'https://api.postzee.app/public/v1');
		assert.equal(credential.test.request.url, '/is-connected');
		assert.equal(credential.test.request.method, 'GET');
		assert.equal(credential.properties[0].typeOptions?.password, true);
		assert.match(credential.documentationUrl, /^https:\/\//);
	});
});

function executeContext(
	params: IDataObject,
	responder: Parameters<typeof fakeContext>[0],
	continueOnFail = false,
) {
	return fakeContext(responder, {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => ({ ...fakeNode, typeVersion: (params.__version as number) ?? 2 }),
		getTimezone: () => 'America/Sao_Paulo',
		continueOnFail: () => continueOnFail,
	});
}

describe('execute (version 2)', () => {
	it('creates a scheduled post with the modern body', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'post',
				operation: 'create',
				platform: 'linkedin',
				channelId: 'ch1',
				postType: 'schedule',
				date: '2026-12-24T09:00:00',
				content: 'Hello',
				media: { items: [{ id: 'm1', path: 'https://cdn.postzee.app/a.png' }] },
				linkedinCarousel: false,
				options: { tags: 'News', shortLink: true },
			},
			() => ok([{ postId: 'p1', channel: { id: 'ch1' } }]),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(items[0].json, { postId: 'p1', channel: { id: 'ch1' } });
		assert.deepEqual(items[0].pairedItem, { item: 0 });
		const body = calls[0].options.body as IDataObject;
		assert.equal(calls[0].options.method, 'POST');
		assert.equal(calls[0].options.url, '/posts');
		assert.equal(body.date, '2026-12-24T12:00:00.000Z');
		assert.equal(body.shortLink, true);
		const post = (body.posts as IDataObject[])[0];
		assert.deepEqual(post.channel, { id: 'ch1' });
		assert.deepEqual(post.settings, { __type: 'linkedin' });
	});

	it('starts one separate job per image without waiting', async () => {
		let n = 0;
		const { context, calls } = executeContext(
			{
				resource: 'image',
				operation: 'generate',
				model: 'nano-banana-2',
				prompt: 'A lighthouse at dusk',
				aspectRatio: '1:1',
				quantity: 2,
				waitForCompletion: false,
				options: {},
			},
			() => ok({ jobId: `job${++n}`, jobType: 'task', status: 'processing' }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(calls.length, 2);
		assert.equal(calls[0].options.url, '/generate-image');
		assert.deepEqual(
			items.map((item) => item.json.jobId),
			['job1', 'job2'],
		);
	});

	it('validates the prompt before spending credits', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'image',
				operation: 'generate',
				model: 'x',
				prompt: 'hi',
				quantity: 1,
				options: {},
			},
			() => ok({}),
		);
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			/at least 5 characters/,
		);
		assert.equal(calls.length, 0);
	});

	it('returns the error as an item with Continue On Fail', async () => {
		const { context } = executeContext(
			{ resource: 'account', operation: 'getCredits' },
			() => fail(401, { msg: 'Invalid API key' }),
			true,
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.match(String(items[0].json.error), /rejected the API key/);
		assert.deepEqual(items[0].pairedItem, { item: 0 });
	});

	it('throws a NodeApiError for API errors', async () => {
		const { context } = executeContext({ resource: 'post', operation: 'get', postId: 'nope' }, () =>
			fail(404, { msg: 'Post not found' }),
		);
		await assert.rejects(node.execute.call(context as unknown as IExecuteFunctions), (error) => {
			assert.ok(error instanceof NodeApiError);
			assert.equal(error.httpCode, '404');
			return true;
		});
	});

	it('limits Get Many results', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'post',
				operation: 'getAll',
				startDate: '2026-12-01T00:00:00Z',
				endDate: '2026-12-31T00:00:00Z',
				returnAll: false,
				limit: 1,
				filters: { customer: 'cu1' },
			},
			() => ok({ posts: [{ id: 'a' }, { id: 'b' }] }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(items.length, 1);
		assert.deepEqual(calls[0].options.qs, {
			startDate: '2026-12-01T00:00:00.000Z',
			endDate: '2026-12-31T00:00:00.000Z',
			customer: 'cu1',
		});
	});

	it('follows avatar list pages until the limit', async () => {
		const { context, calls } = executeContext(
			{ resource: 'avatar', operation: 'getAll', scope: 'mine', returnAll: true, filters: {} },
			(_options, call) =>
				call === 1
					? ok({ items: [{ id: 'a1' }], nextCursor: 'c2' })
					: ok({ items: [{ id: 'a2' }], nextCursor: null }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(
			items.map((item) => item.json.id),
			['a1', 'a2'],
		);
		assert.equal((calls[1].options.qs as IDataObject).cursor, 'c2');
	});
});

describe('execute (version 1)', () => {
	it('keeps the legacy create post behaviour and maps Farcaster', async () => {
		const { context, calls } = executeContext(
			{
				__version: 1,
				operation: 'createPost',
				type: 'now',
				shortLink: false,
				platform: 'farcaster',
				channel: 'ch9',
				group: '',
				tags: {},
				contentItems: { contentItem: [{ content: 'gm', id: '', image: {} }] },
			},
			() => ok([{ postId: 'p9' }]),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(items[0].json.postId, 'p9');
		const body = calls[0].options.body as IDataObject;
		assert.deepEqual((body.posts as IDataObject[])[0].settings, { __type: 'wrapcast' });
	});
});
