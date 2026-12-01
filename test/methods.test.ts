import { describe, it } from 'vitest';
import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';

import { Postzee } from '../nodes/Postzee/Postzee.node';
import {
	platformName,
	toAvatarResults,
	toChannelResults,
	toHeygenAvatarResults,
	toHeygenVoiceResults,
	toImageModelOptions,
	toVideoModelOptions,
	v2ListSearch,
	v2LoadOptions,
} from '../nodes/Postzee/v2/methods';
import { locatorValue } from '../nodes/Postzee/v2/actions';
import { assert, fail, fakeContext, fakeNode, ok } from './helpers';

const node = new Postzee();

const CHANNELS = [
	{ id: 'c2', name: 'Zeta Page', platform: 'linkedin-page', disabled: false },
	{
		id: 'c1',
		name: 'Acme Store',
		platform: 'instagram',
		disabled: false,
		customer: { id: 'cu1', name: 'Acme' },
	},
	{ id: 'c3', name: 'acme.tiktok', platform: 'tiktok', disabled: true },
	{ name: 'no id' },
];

function loadContext(responder: Parameters<typeof fakeContext>[0], params: IDataObject = {}) {
	return fakeContext(responder, {
		getCurrentNodeParameter: (name: string) => params[name],
	});
}

describe('list parsing', () => {
	it('labels channels with platform, customer and disabled state, sorted by name', () => {
		const results = toChannelResults(CHANNELS);
		assert.deepEqual(results, [
			{ name: 'Acme Store (Instagram (Facebook Business), Acme)', value: 'c1' },
			{ name: 'acme.tiktok (TikTok, disabled)', value: 'c3' },
			{ name: 'Zeta Page (LinkedIn Page)', value: 'c2' },
		]);
	});

	it('filters channels by platform and by search text', () => {
		assert.deepEqual(toChannelResults(CHANNELS, undefined, 'instagram'), [
			{ name: 'Acme Store (Acme)', value: 'c1' },
		]);
		assert.deepEqual(
			toChannelResults(CHANNELS, 'tik').map((r) => r.value),
			['c3'],
		);
		assert.deepEqual(
			toChannelResults(CHANNELS, 'acme').map((r) => r.value),
			['c1', 'c3'],
		);
		assert.deepEqual(toChannelResults([], 'x'), []);
	});

	it('names platforms and keeps unknown identifiers', () => {
		assert.equal(platformName('wrapcast'), 'Farcaster (Warpcast)');
		assert.equal(platformName('newnet'), 'newnet');
	});

	it('maps image and video models', () => {
		assert.deepEqual(
			toImageModelOptions([
				{ model: 'b', displayName: 'Beta', supportsReferenceImages: true },
				{ model: 'a', displayName: 'Alpha', supportsReferenceImages: false },
				{ displayName: 'broken' },
			]),
			[
				{ name: 'Alpha', value: 'a', description: 'Text to image only' },
				{ name: 'Beta', value: 'b', description: 'Accepts reference images' },
			],
		);
		assert.deepEqual(toVideoModelOptions([{ identifier: 'veo3.1', title: 'Veo 3.1' }]), [
			{ name: 'Veo 3.1', value: 'veo3.1', description: undefined },
		]);
	});

	it('maps HeyGen avatars and voices and searches them', () => {
		const avatars = [
			{ avatar_id: 'a1', name: 'Anna', type: 'avatar' },
			{ avatar_id: 't1', name: 'Me', type: 'talking_photo' },
		];
		assert.deepEqual(toHeygenAvatarResults(avatars), [
			{ name: 'Anna (Avatar)', value: 'a1' },
			{ name: 'Me (Photo Avatar)', value: 't1' },
		]);
		assert.deepEqual(
			toHeygenAvatarResults(avatars, 'me').map((r) => r.value),
			['t1'],
		);
		const voices = [
			{ voice_id: 'v1', name: 'Clara', language: 'Portuguese', gender: 'female', source: 'public' },
			{ voice_id: 'v2', name: 'John', language: 'English', gender: null, source: 'private' },
		];
		assert.deepEqual(toHeygenVoiceResults(voices), [
			{ name: 'Clara - Portuguese - female', value: 'v1' },
			{ name: 'John - English - own', value: 'v2' },
		]);
		assert.deepEqual(
			toHeygenVoiceResults(voices, 'portu').map((r) => r.value),
			['v1'],
		);
	});

	it('shows the status of avatars that are not ready', () => {
		assert.deepEqual(
			toAvatarResults([
				{ id: 'x1', name: 'Luna', status: 'ready' },
				{ id: 'x2', name: 'Max', status: 'generating' },
			]),
			[
				{ name: 'Luna', value: 'x1' },
				{ name: 'Max (generating)', value: 'x2' },
			],
		);
	});

	it('reads resource locator values and legacy strings', () => {
		assert.equal(locatorValue({ __rl: true, mode: 'list', value: ' c1 ' }), 'c1');
		assert.equal(locatorValue('c2'), 'c2');
		assert.equal(locatorValue(undefined), '');
		assert.equal(locatorValue({ __rl: true, mode: 'id', value: null }), '');
	});
});

describe('list search methods', () => {
	it('searches channels of the chosen platform', async () => {
		const { context, calls } = loadContext(() => ok(CHANNELS), { platform: 'tiktok' });
		const result = await v2ListSearch.searchChannelsForPlatform.call(
			context as unknown as ILoadOptionsFunctions,
		);
		assert.equal(calls[0].options.url, '/channels');
		assert.equal(calls[0].credential, 'postzeeApi');
		assert.deepEqual(result.results, [{ name: 'acme.tiktok (disabled)', value: 'c3' }]);
	});

	it('searches avatars on the server and passes the cursor along', async () => {
		const { context, calls } = loadContext(() =>
			ok({ items: [{ id: 'x1', name: 'Luna', status: 'ready' }], nextCursor: 'next-1' }),
		);
		const result = await v2ListSearch.searchAvatars.call(
			context as unknown as ILoadOptionsFunctions,
			' lu ',
			'cur-0',
		);
		assert.deepEqual(calls[0].options.qs, { scope: 'mine', q: 'lu', cursor: 'cur-0' });
		assert.deepEqual(result, {
			results: [{ name: 'Luna', value: 'x1' }],
			paginationToken: 'next-1',
		});

		const last = loadContext(() => ok({ items: [], nextCursor: null }));
		const empty = await v2ListSearch.searchAvatars.call(
			last.context as unknown as ILoadOptionsFunctions,
		);
		assert.deepEqual(last.calls[0].options.qs, { scope: 'mine' });
		assert.deepEqual(empty, { results: [], paginationToken: undefined });
	});

	it('explains why HeyGen lists are empty when HeyGen is not connected', async () => {
		const { context } = loadContext(() =>
			fail(400, { message: 'HeyGen not configured for this team' }),
		);
		await assert.rejects(
			v2ListSearch.searchHeygenVoices.call(context as unknown as ILoadOptionsFunctions),
			/HeyGen not configured/,
		);
	});

	it('explains a missing subscription', async () => {
		const { context } = loadContext(() => fail(401, { msg: 'No subscription found' }));
		await assert.rejects(
			v2ListSearch.searchChannels.call(context as unknown as ILoadOptionsFunctions),
			/no active subscription/,
		);
	});

	it('lists prompt models for the chosen media type', async () => {
		const video = loadContext(() => ok([{ identifier: 'veo3.1', title: 'Veo 3.1' }]), {
			mediaType: 'video',
		});
		const options = (await v2LoadOptions.getPromptModels.call(
			video.context as unknown as ILoadOptionsFunctions,
		)) as INodePropertyOptions[];
		assert.equal(video.calls[0].options.url, '/video-models');
		assert.deepEqual(
			options.map((o) => o.value),
			['', 'veo3.1'],
		);
		const image = loadContext(() => ok([]), { mediaType: 'image' });
		await v2LoadOptions.getPromptModels.call(image.context as unknown as ILoadOptionsFunctions);
		assert.equal(image.calls[0].options.url, '/image-models');
	});
});

describe('node naming and pickers', () => {
	const v2 = node.description.properties.filter(
		(p) => (p.displayOptions?.show?.['@version'] as number[])?.[0] === 2,
	);

	it('gives every version 2 operation a sentence case action naming its resource', () => {
		const operations = v2.filter((p) => p.name === 'operation');
		for (const property of operations) {
			for (const option of property.options as Array<{ name: string; action?: string }>) {
				assert.ok(option.action, `operation "${option.name}" has no action`);
				const action = option.action as string;
				assert.equal(action[0], action[0].toUpperCase(), action);
				assert.equal(action.slice(1), action.slice(1).toLowerCase(), action);
			}
		}
	});

	it('names new nodes after the action and keeps a readable subtitle', () => {
		assert.equal(node.description.defaults.name, 'Postzee');
		assert.match(String(node.description.subtitle), /\$parameter\["operation"\] \+ ": "/);
	});

	it('only references list search methods that exist', () => {
		const methods = Object.keys(node.methods.listSearch);
		const walk = (properties: INodeProperties[]) => {
			for (const property of properties) {
				for (const mode of property.modes ?? []) {
					const method = mode.typeOptions?.searchListMethod;
					if (method) assert.ok(methods.includes(method), `unknown list search ${method}`);
				}
				if (Array.isArray(property.options)) {
					walk(property.options.filter((o) => 'type' in o) as INodeProperties[]);
				}
			}
		};
		walk(node.description.properties);
	});
});

function executeContext(params: IDataObject, responder: Parameters<typeof fakeContext>[0]) {
	return fakeContext(responder, {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => fakeNode,
		getTimezone: () => 'UTC',
		continueOnFail: () => false,
	});
}

describe('execute with pickers', () => {
	it('detects the HeyGen avatar type and reads locator values', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'video',
				operation: 'generateAvatarVideo',
				script: 'Hello there, this is a test script.',
				avatarId: { __rl: true, mode: 'list', value: 't1' },
				voiceId: { __rl: true, mode: 'id', value: 'v1' },
				waitForCompletion: false,
			},
			(options) =>
				options.url === '/heygen-avatars'
					? ok([{ avatar_id: 't1', name: 'Me', type: 'talking_photo' }])
					: ok({ jobId: 'j1', status: 'processing' }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.deepEqual(items[0].json, { jobId: 'j1', status: 'processing' });
		assert.equal(calls[1].options.url, '/generate-heygen-video');
		assert.deepEqual(calls[1].options.body, {
			script: 'Hello there, this is a test script.',
			avatarId: 't1',
			avatarType: 'talking_photo',
			voiceId: 'v1',
		});
	});

	it('skips the lookup when the avatar type is chosen', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'video',
				operation: 'generateAvatarVideo',
				script: 'Hello there, this is a test script.',
				avatarId: 'a1',
				avatarType: 'avatar',
				voiceId: 'v1',
				waitForCompletion: false,
			},
			() => ok({ jobId: 'j2' }),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(calls.length, 1);
		assert.equal((calls[0].options.body as IDataObject).avatarType, 'avatar');
	});

	it('sends the avatar picked in the image options', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'image',
				operation: 'generate',
				model: 'nano-banana-2',
				prompt: 'A cat on a sofa',
				quantity: 1,
				waitForCompletion: false,
				options: { avatarId: { __rl: true, mode: 'list', value: 'x1' } },
			},
			() => ok({ jobId: 'j3' }),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal((calls[0].options.body as IDataObject).avatarId, 'x1');
	});

	it('posts on the channel picked from the list', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'post',
				operation: 'create',
				platform: 'x',
				channelId: { __rl: true, mode: 'list', value: 'c9' },
				postType: 'now',
				content: 'Hi',
			},
			() => ok([{ postId: 'p1' }]),
		);
		await node.execute.call(context as unknown as IExecuteFunctions);
		const posts = (calls[0].options.body as IDataObject).posts as IDataObject[];
		assert.deepEqual(posts[0].channel, { id: 'c9' });
	});

	it('returns deleted: true when deleting', async () => {
		const { context, calls } = executeContext(
			{
				resource: 'avatar',
				operation: 'delete',
				avatarId: { __rl: true, mode: 'id', value: 'x1' },
			},
			() => ok({ success: true }),
		);
		const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
		assert.equal(calls[0].options.method, 'DELETE');
		assert.equal(calls[0].options.url, '/avatars/x1');
		assert.deepEqual(items[0].json, { success: true, deleted: true, id: 'x1' });
	});
});
