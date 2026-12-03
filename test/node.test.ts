import { describe, it } from 'vitest';
import type {
	IDataObject,
	IExecuteFunctions,
	INodeParameters,
	INodeProperties,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { Postzee } from '../nodes/Postzee/Postzee.node';
import { PostzeeApi } from '../credentials/PostzeeApi.credentials';
import { assert, fail, fakeContext, fakeNode, ok } from './helpers';
import pkg from '../package.json';

const node = new Postzee();
const description = node.description;

type VersionCondition = number | { _cnd: { gte: number } };

function versionOf(property: INodeProperties): VersionCondition[] {
	return (property.displayOptions?.show?.['@version'] as VersionCondition[]) ?? [];
}

/** Whether a parameter is shown on nodes of the given version. */
function shownOn(property: INodeProperties, version: number): boolean {
	return versionOf(property).some((condition) =>
		typeof condition === 'number' ? condition === version : version >= condition._cnd.gte,
	);
}

describe('node description', () => {
	it('is versioned with version 2.1 as default', () => {
		assert.deepEqual(description.version, [1, 2, 2.1]);
		assert.equal(description.defaultVersion, 2.1);
		assert.equal(description.name, 'postzee');
		assert.equal(description.usableAsTool, true);
	});

	it('shows the same parameters on 2 and 2.1, plus Simplify and TikTok compliance on 2.1 only', () => {
		const ONLY_21 = ['simplify', 'tiktokDisclose', 'tiktokLegalNotice', 'tiktokLegalNoticeBranded'];
		const names = (version: number) =>
			description.properties.filter((p) => shownOn(p, version)).map((p) => p.name);
		const v2 = [...new Set(names(2))].sort();
		const v21 = [...new Set(names(2.1))].sort();
		assert.deepEqual(
			v21.filter((name) => !ONLY_21.includes(name)),
			v2,
		);
		for (const name of ONLY_21) assert.equal(v2.includes(name), false, name);
		assert.equal(names(2.1).filter((name) => name === 'simplify').length, 3);
	});

	it('has no preselected TikTok privacy on 2.1 and keeps the version 2 default', () => {
		const privacy = description.properties.filter(
			(p) => p.name === 'tiktokPrivacy' && (shownOn(p, 2) || shownOn(p, 2.1)),
		);
		assert.equal(privacy.length, 2);
		const on2 = privacy.filter((p) => shownOn(p, 2));
		const on21 = privacy.filter((p) => shownOn(p, 2.1));
		assert.equal(on2.length, 1);
		assert.equal(on21.length, 1);
		assert.equal(on2[0].default, 'PUBLIC_TO_EVERYONE');
		assert.equal(on21[0].default, '');
		assert.equal(on21[0].required, true);
		for (const name of ['tiktokComment', 'tiktokDuet', 'tiktokStitch', 'tiktokDisclose']) {
			const property = description.properties.find((p) => p.name === name && shownOn(p, 2.1));
			assert.equal(property?.default, false, name);
		}
		for (const name of ['tiktokOwnBrand', 'tiktokBrandedContent']) {
			const property = description.properties.find((p) => p.name === name && shownOn(p, 2.1));
			assert.deepEqual(property?.displayOptions?.show?.tiktokDisclose, [true], name);
		}
	});

	it('never shows a version 1 parameter on version 2 nodes', () => {
		for (const property of description.properties) {
			const on1 = shownOn(property, 1);
			const on2 = shownOn(property, 2) || shownOn(property, 2.1);
			assert.ok(on1 !== on2, `${property.name} is shown on versions 1 and 2`);
		}
	});

	it('uses e.g. placeholders and Title Case labels on version 2', () => {
		const walk = (properties: INodeProperties[]) => {
			for (const property of properties) {
				if (
					property.placeholder &&
					!/^Add /.test(property.placeholder) &&
					property.type !== 'collection'
				) {
					assert.match(property.placeholder, /^e\.g\. /, `${property.name} placeholder`);
				}
				for (const mode of property.modes ?? []) {
					if (mode.placeholder) assert.match(mode.placeholder, /^e\.g\. /);
				}
				if (Array.isArray(property.options)) {
					walk(property.options.filter((o) => 'type' in o) as INodeProperties[]);
					for (const group of property.options) {
						if ('values' in group) walk(group.values);
					}
				}
			}
		};
		walk(description.properties.filter((p) => shownOn(p, 2.1)));
	});

	it('uses an SVG icon for both themes', () => {
		const icon = description.icon as { light: string; dark: string };
		for (const path of [icon.light, icon.dark]) {
			assert.match(path, /^file:.+\.svg$/);
		}
	});

	it('keeps version 1 parameters as they were', () => {
		const v1 = description.properties.filter((p) => shownOn(p, 1));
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
		const v2 = description.properties.filter((p) => shownOn(p, 2));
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
		assert.equal(
			(credential.test.request.headers as IDataObject)['x-postzee-client'],
			`n8n-nodes-postzee/${pkg.version}`,
		);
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
		getNodeParameter: (
			name: string,
			_i: number,
			fallback?: unknown,
			options?: { extractValue?: boolean },
		) => {
			const value = name in params ? params[name] : fallback;
			if (options?.extractValue && value && typeof value === 'object' && 'value' in value) {
				return (value as IDataObject).value;
			}
			return value;
		},
		getNode: () => ({
			...fakeNode,
			typeVersion: (params.__version as number) ?? 2,
			// Raw parameters as saved in the workflow ("=..." for an expression).
			parameters: (params.__stored as INodeParameters) ?? {},
		}),
		getTimezone: () => (params.__timezone as string) ?? 'America/Sao_Paulo',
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
		// The picked digits are the team wall clock: no conversion.
		assert.equal(body.date, '2026-12-24T09:00:00');
		assert.equal(body.shortLink, true);
		const post = (body.posts as IDataObject[])[0];
		assert.deepEqual(post.channel, { id: 'ch1' });
		assert.deepEqual(post.settings, { __type: 'linkedin' });
	});

	it('returns the free slot date as an exact UTC moment, safe to map into Create', async () => {
		const { context } = executeContext(
			{ resource: 'channel', operation: 'getFreeSlot', channelId: 'ch1' },
			() =>
				ok({
					date: '2026-12-16T10:00:00',
					local: '2026-12-16T07:00',
					timezone: 'America/Sao_Paulo',
					utcOffset: '-03:00',
					utc: '2026-12-16T10:00:00.000Z',
				}),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(items[0].json.date, '2026-12-16T10:00:00.000Z');
		assert.equal(items[0].json.local, '2026-12-16T07:00');
		// An older API without `utc` keeps its answer unchanged.
		const legacy = executeContext(
			{ resource: 'channel', operation: 'getFreeSlot', channelId: 'ch1' },
			() => ok({ date: '2026-12-16T10:00:00' }),
		);
		const [old] = await node.execute.call(legacy.context as unknown as IExecuteFunctions);
		assert.equal(old[0].json.date, '2026-12-16T10:00:00');
	});

	describe('Post > Create date (3.2.0)', () => {
		const create = (extra: IDataObject) =>
			executeContext(
				{
					resource: 'post',
					operation: 'create',
					platform: 'linkedin',
					channelId: 'ch1',
					content: 'Hello',
					media: {},
					linkedinCarousel: false,
					options: {},
					...extra,
				},
				() => ok([{ postId: 'p1' }]),
			);
		const sentBody = async (extra: IDataObject) => {
			const { context, calls } = create(extra);
			await node.execute.call(context as unknown as IExecuteFunctions);
			return calls[0].options.body as IDataObject;
		};

		it('sends the picked digits as the team wall clock, whatever the workflow zone', async () => {
			for (const zone of ['America/Sao_Paulo', 'America/New_York', 'Pacific/Auckland', 'UTC']) {
				const body = await sentBody({
					postType: 'schedule',
					date: '2027-01-15T09:00:00',
					__timezone: zone,
					__stored: { date: '2027-01-15T09:00:00' },
				});
				assert.equal(body.date, '2027-01-15T09:00:00', zone);
			}
		});

		it("keeps a typed offset even when it is the workflow zone's own", async () => {
			for (const [zone, date] of [
				['America/New_York', '2027-01-15T09:00:00-05:00'],
				['UTC', '2027-01-15T09:00:00+00:00'],
			]) {
				const body = await sentBody({
					postType: 'schedule',
					date,
					__timezone: zone,
					__stored: { date },
				});
				assert.equal(body.date, date, zone);
			}
		});

		it('keeps the instant of an expression: offset unchanged, Z as +00:00', async () => {
			const offset = await sentBody({
				postType: 'schedule',
				date: '2027-01-15T09:00:00.000-03:00',
				__timezone: 'America/Sao_Paulo',
				__stored: { date: '={{ $now.plus({ days: 1 }).toISO() }}' },
			});
			assert.equal(offset.date, '2027-01-15T09:00:00.000-03:00');
			const zulu = await sentBody({
				postType: 'schedule',
				date: '2027-01-15T12:00:00.000Z',
				__stored: { date: '={{ $json.when }}' },
			});
			assert.equal(zulu.date, '2027-01-15T12:00:00.000+00:00');
		});

		it('sends a Luxon DateTime or a Date from an expression with its offset', async () => {
			const luxon = await sentBody({
				postType: 'schedule',
				// What a Luxon DateTime in Sao Paulo answers (n8n passes the object itself).
				date: { isLuxonDateTime: true, toISO: () => '2027-01-15T09:00:00.000-03:00' },
				__stored: { date: '={{ $now }}' },
			});
			assert.equal(luxon.date, '2027-01-15T09:00:00-03:00');
			const js = await sentBody({
				postType: 'schedule',
				date: new Date('2027-01-15T12:00:00Z'),
				__stored: { date: '={{ new Date() }}' },
			});
			assert.equal(js.date, '2027-01-15T12:00:00+00:00');
		});

		it('sends no date for "now" and drafts', async () => {
			for (const postType of ['now', 'draft']) {
				const body = await sentBody({ postType, date: '2027-01-15T09:00:00' });
				assert.equal('date' in body, false, postType);
				assert.equal(body.type, postType);
			}
		});

		it('refuses a date without a time before calling the API', async () => {
			const { context, calls } = create({ postType: 'schedule', date: '2027-01-15' });
			await assert.rejects(
				node.execute.call(context as unknown as IExecuteFunctions),
				/has no time/,
			);
			assert.equal(calls.length, 0);
		});

		it('passes the scheduledFor echo of the API through untouched', async () => {
			const scheduledFor = {
				local: '2027-01-15T09:00',
				timezone: 'America/Sao_Paulo',
				utcOffset: '-03:00',
				utc: '2027-01-15T12:00:00.000Z',
				weekday: 'sexta-feira',
				dateLabel: 'sexta-feira, 15/01/2027 às 09:00',
				interpretation: 'team_local',
				kind: 'wall_clock',
				warnings: [],
			};
			const { context } = executeContext(
				{
					resource: 'post',
					operation: 'create',
					platform: 'linkedin',
					channelId: 'ch1',
					postType: 'schedule',
					date: '2027-01-15T09:00:00',
					content: 'Hello',
					media: {},
					linkedinCarousel: false,
					options: {},
				},
				() => ok([{ postId: 'p1', scheduledFor }]),
			);
			const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
			assert.deepEqual(items[0].json, { postId: 'p1', scheduledFor });
		});
	});

	it('asks for the posts of a team day with the Day filter', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'post',
				operation: 'getAll',
				returnAll: true,
				filters: { day: '2027-01-15', customer: 'cu1' },
			},
			() => ok({ posts: [] }),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(calls[0].options.qs, { day: '2027-01-15', customer: 'cu1' });

		const older = executeContext(
			{
				resource: 'post',
				operation: 'getAll',
				returnAll: true,
				filters: { day: '2027-01-15T00:00:00' },
			},
			() => ok({ posts: [] }),
		);
		await node.execute.call(older.context as unknown as IExecuteFunctions);
		assert.deepEqual(older.calls[0].options.qs, { day: '2027-01-15' });
	});

	it('deletes a post; Remove From Calendar Only is on by default, off sends removeFromCalendarOnly=false', async () => {
		const plain = executeContext({ resource: 'post', operation: 'delete', postId: 'p 1' }, () =>
			ok({ deleted: true, status: 'deleted', postIds: ['p 1'] }),
		);
		const [[item]] = await node.execute.call(plain.context as unknown as IExecuteFunctions);
		assert.equal(plain.calls[0].options.method, 'DELETE');
		assert.equal(plain.calls[0].options.url, '/posts/p%201');
		assert.deepEqual(plain.calls[0].options.qs, { removeFromCalendarOnly: 'true' });
		assert.equal(item.json.status, 'deleted');
		assert.equal(item.json.deleted, true);

		const strict = executeContext(
			{ resource: 'post', operation: 'delete', postId: 'p1', removeFromCalendarOnly: false },
			() => ok({ deleted: true, status: 'deleted' }),
		);
		await node.execute.call(strict.context as unknown as IExecuteFunctions);
		assert.deepEqual(strict.calls[0].options.qs, { removeFromCalendarOnly: 'false' });
	});

	it('explains a published post refused without Remove From Calendar Only', async () => {
		const { context } = executeContext({ resource: 'post', operation: 'delete', postId: 'p1', removeFromCalendarOnly: false }, () =>
			fail(409, { code: 'post_published', message: 'This post is already live.' }),
		);
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			(e: unknown) => {
				const err = e as Error & { description?: string };
				return /already live/.test(err.message) && /Remove From Calendar Only/.test(err.description ?? '');
			},
		);
	});

	it('needs the period when no Day is set', async () => {
		const { context, calls } = executeContext(
			{ resource: 'post', operation: 'getAll', returnAll: true, filters: {} },
			() => ok({ posts: [] }),
		);
		await assert.rejects(node.execute.call(context as unknown as IExecuteFunctions), /startDate/);
		assert.equal(calls.length, 0);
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

describe('execute (version 2, audit round 2)', () => {
	const createPost = (extra: IDataObject) => ({
		resource: 'post',
		operation: 'create',
		platform: 'facebook',
		channelId: { __rl: true, mode: 'list', value: 'ch1' },
		postType: 'now',
		content: 'Hello',
		options: {},
		...extra,
	});

	it('refuses media URLs POST /posts does not accept, before calling the API', async () => {
		for (const path of [
			'https://cdn.postzee.app/a.heic',
			'https://cdn.postzee.app/a.pdf',
			'https://cdn.postzee.app/a',
			'https://cdn.postzee.app/.png',
			'https://cdn.postzee.app/?file=a.png',
		]) {
			const { context, calls } = executeContext(
				createPost({ media: { items: [{ id: 'm1', path }] } }),
				() => ok([]),
			);
			await assert.rejects(
				node.execute.call(context as unknown as IExecuteFunctions),
				/cannot be attached to a post/,
			);
			assert.equal(calls.length, 0);
		}
	});

	it('checks thread media too', async () => {
		const { context, calls } = executeContext(
			createPost({
				options: { thread: { messages: [{ content: 'more', media: 'm2|https://cdn/b.avi' }] } },
			}),
			() => ok([]),
		);
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			/cannot be attached/,
		);
		assert.equal(calls.length, 0);
	});

	it('sends the Facebook link and accepts the extensions of the API (any case, query ignored)', async () => {
		const media = [
			'a.png',
			'b.jpg',
			'c.jpeg',
			'd.gif',
			'e.mp4',
			'f.webp',
			'g.mov',
			'h.webm',
			'i.PNG',
			'j.MOV',
			'k.jpg?width=1080',
			'l.webp#top',
		].map((file, n) => ({
			id: `m${n}`,
			path: `https://cdn.postzee.app/${file}`,
		}));
		const { context, calls } = executeContext(
			createPost({ media: { items: media }, facebookUrl: 'https://example.com/post' }),
			() => ok([{ postId: 'p1' }]),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		const post = ((calls[0].options.body as IDataObject).posts as IDataObject[])[0];
		assert.deepEqual(post.settings, { __type: 'facebook', url: 'https://example.com/post' });
	});

	const postList = {
		posts: [
			{
				id: 'p1',
				state: 'PUBLISHED',
				publishDate: '2026-12-02T10:00:00.000Z',
				content: 'Hi',
				image: '[]',
				group: 'g1',
				releaseURL: 'https://x.com/1',
				releaseId: '1',
				tags: [],
				trial: null,
				channel: { id: 'ch1', platform: 'x', name: 'Acme', picture: 'p.png' },
			},
		],
	};
	const listParams = {
		resource: 'post',
		operation: 'getAll',
		startDate: '2026-12-01T00:00:00Z',
		endDate: '2026-12-31T00:00:00Z',
		returnAll: true,
		filters: {},
	};

	it('simplifies Post > Get Many on version 2.1 by default', async () => {
		const { context } = executeContext({ ...listParams, __version: 2.1 }, () => ok(postList));
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(items[0].json, {
			id: 'p1',
			state: 'PUBLISHED',
			publishDate: '2026-12-02T10:00:00.000Z',
			content: 'Hi',
			releaseURL: 'https://x.com/1',
			errorMessage: null,
			group: 'g1',
			channelId: 'ch1',
			channelName: 'Acme',
			platform: 'x',
		});
	});

	it('keeps the scheduledFor echo when simplifying', async () => {
		const scheduledFor = { local: '2026-12-02T07:00', timezone: 'America/Sao_Paulo' };
		const { context } = executeContext({ ...listParams, __version: 2.1 }, () =>
			ok({ posts: [{ ...postList.posts[0], scheduledFor }] }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(items[0].json.scheduledFor, scheduledFor);
	});

	it('keeps the raw answer on version 2 and when Simplify is off', async () => {
		for (const params of [
			{ ...listParams, __version: 2, simplify: true },
			{ ...listParams, __version: 2.1, simplify: false },
		]) {
			const { context } = executeContext(params, () => ok(postList));
			const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
			assert.deepEqual(items[0].json, postList.posts[0]);
		}
	});

	it('simplifies Avatar > Get on version 2.1', async () => {
		const avatar = {
			id: 'a1',
			name: 'Ana',
			status: 'ready',
			renderStyle: 'realistic',
			gender: 'female',
			ageRange: '25-34',
			ethnicity: 'latino',
			aspectRatio: '4:5',
			coverUrl: 'https://cdn/c.png',
			createdAt: '2026-12-01',
			likesCount: 0,
			images: [
				{ id: 'i1', kind: 'front', url: 'https://cdn/1.png' },
				{ id: 'i2', kind: 'back', url: null },
			],
		};
		const { context } = executeContext(
			{
				__version: 2.1,
				resource: 'avatar',
				operation: 'get',
				avatarId: { __rl: true, mode: 'id', value: 'a1' },
			},
			() => ok(avatar),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(items[0].json, {
			id: 'a1',
			name: 'Ana',
			status: 'ready',
			renderStyle: 'realistic',
			gender: 'female',
			ageRange: '25-34',
			aspectRatio: '4:5',
			coverUrl: 'https://cdn/c.png',
			imageUrls: ['https://cdn/1.png'],
			createdAt: '2026-12-01',
		});
	});

	it('falls back to "avatar" when the HeyGen avatar list cannot be read', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'video',
				operation: 'generateAvatarVideo',
				avatarId: { __rl: true, mode: 'id', value: 'Abigail_1' },
				voiceId: { __rl: true, mode: 'id', value: 'v1' },
				script: 'Hello and welcome to our weekly update.',
				waitForCompletion: false,
				avatarVideoOptions: {},
			},
			(options) =>
				options.url === '/heygen-avatars'
					? fail(503, { message: 'down' })
					: ok({ jobId: 'job1', status: 'processing' }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(items[0].json.jobId, 'job1');
		assert.equal((calls[1].options.body as IDataObject).avatarType, 'avatar');
	});

	it('filters channels by platform', async () => {
		const { context } = executeContext(
			{
				resource: 'channel',
				operation: 'getAll',
				returnAll: true,
				filters: { platform: 'x', includeDisabled: false },
			},
			() =>
				ok([
					{ id: '1', platform: 'x', disabled: false },
					{ id: '2', platform: 'x', disabled: true },
					{ id: '3', platform: 'linkedin', disabled: false },
				]),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(
			items.map((item) => item.json.id),
			['1'],
		);
	});
});

describe('execute (version 2.1, audit round 3)', () => {
	const tiktokPost = (extra: IDataObject) => ({
		__version: 2.1,
		resource: 'post',
		operation: 'create',
		platform: 'tiktok',
		channelId: { __rl: true, mode: 'list', value: 'tt1' },
		postType: 'now',
		content: 'Hello',
		media: { items: [{ id: 'm1', path: 'https://cdn.postzee.app/v.mp4' }] },
		options: {},
		...extra,
	});

	it('requires an explicit TikTok privacy on 2.1, before calling the API', async () => {
		const { context, calls } = executeContext(tiktokPost({}), () => ok([]));
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			/Choose who can watch the video/,
		);
		assert.equal(calls.length, 0);
	});

	it('keeps the version 2 behaviour (default privacy sent by n8n)', async () => {
		const { context, calls } = executeContext(
			tiktokPost({ __version: 2, tiktokPrivacy: 'PUBLIC_TO_EVERYONE', tiktokBrandedContent: true }),
			() => ok([{ postId: 'p1' }]),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		const post = ((calls[0].options.body as IDataObject).posts as IDataObject[])[0];
		const settings = post.settings as IDataObject;
		assert.equal(settings.privacy_level, 'PUBLIC_TO_EVERYONE');
		assert.equal(settings.brand_content_toggle, true);
	});

	it('requires Your Brand or Branded Content when disclosure is on', async () => {
		const { context, calls } = executeContext(
			tiktokPost({ tiktokPrivacy: 'PUBLIC_TO_EVERYONE', tiktokDisclose: true }),
			() => ok([]),
		);
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			/promotes yourself, a third party, or both/,
		);
		assert.equal(calls.length, 0);
	});

	it('refuses private branded content', async () => {
		const { context, calls } = executeContext(
			tiktokPost({ tiktokPrivacy: 'SELF_ONLY', tiktokDisclose: true, tiktokBrandedContent: true }),
			() => ok([]),
		);
		await assert.rejects(
			node.execute.call(context as unknown as IExecuteFunctions),
			/Branded content cannot be private/,
		);
		assert.equal(calls.length, 0);
	});

	it('sends the brand switches only when disclosure is on', async () => {
		for (const [disclose, expected] of [
			[false, false],
			[true, true],
		] as const) {
			const { context, calls } = executeContext(
				tiktokPost({
					tiktokPrivacy: 'FOLLOWER_OF_CREATOR',
					tiktokDisclose: disclose,
					tiktokOwnBrand: true,
					tiktokBrandedContent: true,
				}),
				() => ok([{ postId: 'p1' }]),
			);
			await node.execute.call(context as unknown as IExecuteFunctions);
			const post = ((calls[0].options.body as IDataObject).posts as IDataObject[])[0];
			const settings = post.settings as IDataObject;
			assert.equal(settings.privacy_level, 'FOLLOWER_OF_CREATOR');
			assert.equal(settings.brand_organic_toggle, expected);
			assert.equal(settings.brand_content_toggle, expected);
			assert.equal(settings.comment, false);
			assert.equal(settings.duet, false);
			assert.equal(settings.stitch, false);
		}
	});

	it('does not let Extra Settings (JSON) bypass the TikTok rules', async () => {
		for (const extraSettings of [
			'{"privacy_level": ""}',
			'{"privacy_level": "SELF_ONLY", "brand_content_toggle": true}',
		]) {
			const { context, calls } = executeContext(
				tiktokPost({ tiktokPrivacy: 'PUBLIC_TO_EVERYONE', options: { extraSettings } }),
				() => ok([]),
			);
			await assert.rejects(
				node.execute.call(context as unknown as IExecuteFunctions),
				/TikTok Privacy|cannot be private/,
			);
			assert.equal(calls.length, 0);
		}
	});

	const enhance = { resource: 'prompt', operation: 'enhance', prompt: 'a cat', mediaType: 'image' };

	it('returns the enhanced prompt', async () => {
		const { context } = executeContext(enhance, () =>
			ok({ enhancedPrompt: 'A fluffy cat', success: true }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(items[0].json.enhancedPrompt, 'A fluffy cat');
	});

	it('throws a NodeApiError when Enhance answers success: false', async () => {
		const { context } = executeContext(enhance, () =>
			ok({ enhancedPrompt: 'a cat', success: false, error: 'All AI providers failed' }),
		);
		await assert.rejects(node.execute.call(context as unknown as IExecuteFunctions), (error) => {
			assert.ok(error instanceof NodeApiError);
			assert.match((error as Error).message, /could not enhance the prompt/);
			assert.match(String((error as NodeApiError).description), /All AI providers failed/);
			return true;
		});
	});

	it('returns the Enhance failure as an item with Continue On Fail', async () => {
		const { context } = executeContext(
			enhance,
			() => ok({ enhancedPrompt: 'a cat', success: false }),
			true,
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.match(String(items[0].json.error), /could not enhance the prompt/);
		assert.deepEqual(items[0].pairedItem, { item: 0 });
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
		assert.equal('date' in body, false);
	});

	it('sends the scheduled date as the team wall clock, Z as +00:00', async () => {
		const send = async (date: string, stored: string) => {
			const { context, calls } = executeContext(
				{
					__version: 1,
					__stored: { date: stored },
					operation: 'createPost',
					type: 'schedule',
					date,
					shortLink: false,
					platform: 'x',
					channel: 'ch9',
					group: '',
					tags: {},
					contentItems: { contentItem: [{ content: 'gm', id: '', image: {} }] },
				},
				() => ok([{ postId: 'p9' }]),
			);
			await node.execute.call(context as unknown as IExecuteFunctions);
			return (calls[0].options.body as IDataObject).date;
		};
		assert.equal(await send('2027-01-15T09:00:00', '2027-01-15T09:00:00'), '2027-01-15T09:00:00');
		assert.equal(
			await send('2027-01-15T12:00:00.000Z', '={{ $json.when }}'),
			'2027-01-15T12:00:00.000+00:00',
		);
	});
});
