import { describe, it } from 'vitest';
import { NodeApiError } from 'n8n-workflow';

import {
	POSTZEE_API_BASE_URL,
	POSTZEE_CLIENT,
	PostzeeApiError,
	buildRequestOptions,
	extractApiMessage,
	mapPostzeeError,
	parseBody,
	parseRetryAfter,
	pathSegment,
	postzeeApiRequest,
} from '../nodes/Postzee/shared/transport';
import { assert, fail, fakeContext, ok } from './helpers';
import pkg from '../package.json';

describe('buildRequestOptions', () => {
	it('targets the public API with full responses and no automatic status errors', () => {
		const options = buildRequestOptions('GET', '/channels');
		assert.equal(options.baseURL, POSTZEE_API_BASE_URL);
		assert.equal(POSTZEE_API_BASE_URL, 'https://api.postzee.app/public/v1');
		assert.equal(options.url, '/channels');
		assert.equal(options.method, 'GET');
		assert.equal(options.returnFullResponse, true);
		assert.equal(options.ignoreHttpStatusErrors, true);
		assert.equal(options.json, true);
		assert.equal(options.body, undefined);
		assert.equal(options.qs, undefined);
	});

	it('never sends a body on GET or DELETE and drops an empty query', () => {
		assert.equal(buildRequestOptions('GET', '/x', { body: { a: 1 }, qs: {} }).body, undefined);
		assert.equal(buildRequestOptions('DELETE', '/x', { body: { a: 1 } }).body, undefined);
		assert.deepEqual(buildRequestOptions('GET', '/x', { qs: { a: 1 } }).qs, { a: 1 });
	});

	it('sends buffers as raw bodies with a longer timeout for uploads', () => {
		const body = Buffer.from('abc');
		const options = buildRequestOptions('POST', '/upload', {
			body,
			isUpload: true,
			headers: { 'Content-Type': 'multipart/form-data; boundary=x' },
		});
		assert.equal(options.json, false);
		assert.equal(options.body, body);
		assert.ok((options.timeout ?? 0) >= 5 * 60_000);
		assert.equal(
			(options.headers as Record<string, string>)['Content-Type'],
			'multipart/form-data; boundary=x',
		);
	});

	it('names the client and its package version on every request', () => {
		assert.equal(POSTZEE_CLIENT, `n8n-nodes-postzee/${pkg.version}`);
		assert.equal(pkg.version, '3.2.0');
		for (const method of ['GET', 'POST', 'DELETE'] as const) {
			const headers = buildRequestOptions(method, '/x').headers as Record<string, string>;
			assert.equal(headers['x-postzee-client'], 'n8n-nodes-postzee/3.2.0');
		}
		const upload = buildRequestOptions('POST', '/upload', {
			body: Buffer.from('x'),
			headers: { 'x-postzee-client': 'other', 'Content-Type': 'multipart/form-data' },
		}).headers as Record<string, string>;
		assert.equal(upload['x-postzee-client'], 'n8n-nodes-postzee/3.2.0');
		assert.equal(upload['Content-Type'], 'multipart/form-data');
	});

	it('does not set any credential header itself', () => {
		const headers = buildRequestOptions('GET', '/x').headers as Record<string, string>;
		assert.equal(
			Object.keys(headers).some((key) => key.toLowerCase() === 'authorization'),
			false,
		);
	});
});

describe('parseRetryAfter', () => {
	it('reads seconds and HTTP dates', () => {
		assert.equal(parseRetryAfter('30'), 30);
		assert.equal(parseRetryAfter('0'), 1);
		assert.equal(parseRetryAfter('2.2'), 3);
		const now = Date.parse('2026-11-30T10:00:00Z');
		assert.equal(parseRetryAfter('Mon, 30 Nov 2026 10:01:00 GMT', now), 60);
		assert.equal(parseRetryAfter(undefined), undefined);
		assert.equal(parseRetryAfter('soon'), undefined);
	});
});

describe('extractApiMessage', () => {
	it('understands the Postzee error shapes', () => {
		assert.equal(extractApiMessage({ msg: 'Invalid API key' }), 'Invalid API key');
		assert.equal(
			extractApiMessage({ message: ['a must be x', 'b must be y'] }),
			'a must be x; b must be y',
		);
		assert.equal(extractApiMessage({ message: { message: 'nested' } }), 'nested');
		assert.equal(extractApiMessage('plain text'), 'plain text');
		assert.equal(extractApiMessage('<html>gateway</html>'), undefined);
	});
});

describe('mapPostzeeError', () => {
	it('maps insufficient credits (sent as HTTP 400)', () => {
		const mapped = mapPostzeeError(400, {
			code: 'INSUFFICIENT_CREDITS',
			message: 'Insufficient credits for this operation',
		});
		assert.match(mapped.message, /Not enough Postzee credits/);
		assert.match(mapped.description, /postzee\.app\/billing/);
		assert.equal(mapped.apiCode, 'INSUFFICIENT_CREDITS');
	});

	it('maps a bad key and a missing subscription', () => {
		assert.match(mapPostzeeError(401, { msg: 'Invalid API key' }).message, /rejected the API key/);
		assert.match(mapPostzeeError(401, { msg: 'No API Key found' }).message, /rejected the API key/);
		assert.match(
			mapPostzeeError(401, { msg: 'No subscription found' }).message,
			/no active subscription/,
		);
	});

	it('maps the delete refusals (409) to what to do in the node', () => {
		const live = mapPostzeeError(409, {
			code: 'post_published',
			message: 'This post is already live on the social network. ...',
			publishedChannels: [{ id: 'c1', name: 'IG', platform: 'instagram' }],
		});
		assert.match(live.message, /already live/);
		assert.match(live.description, /Remove From Calendar Only \(Published Posts\)/);
		assert.equal(live.apiCode, 'post_published');
		assert.deepEqual(live.raw.publishedChannels, [{ id: 'c1', name: 'IG', platform: 'instagram' }]);
		const running = mapPostzeeError(409, { code: 'post_publishing', message: 'x' });
		assert.match(running.message, /being published right now/);
		assert.match(running.description, /Try again in a minute/);
		// Another 409 keeps the API message.
		assert.equal(mapPostzeeError(409, { message: 'Other conflict' }).message, 'Other conflict');
	});

	it('maps plan limits, forbidden, not found and file errors', () => {
		const plan = mapPostzeeError(402, {
			message: 'You have reached the maximum number of posts for your subscription.',
			url: 'https://postzee.app/billing',
		});
		assert.match(plan.message, /plan limit/);
		assert.match(plan.description, /maximum number of posts/);
		assert.equal(plan.raw.url, 'https://postzee.app/billing');
		assert.match(mapPostzeeError(403, { message: 'Forbidden' }).message, /not allowed/);
		assert.match(mapPostzeeError(404, { msg: 'Post not found' }).description, /Post not found/);
		assert.match(mapPostzeeError(415, {}).message, /file type/);
	});

	it('maps rate limits with Retry-After', () => {
		const mapped = mapPostzeeError(
			429,
			{ message: 'ThrottlerException: Too Many Requests' },
			{ 'Retry-After': '42' },
		);
		assert.equal(mapped.retryAfterSeconds, 42);
		assert.match(mapped.description, /42 seconds/);
	});

	it('maps server errors and keeps validation messages', () => {
		assert.match(
			mapPostzeeError(502, '<html>bad gateway</html>').message,
			/temporarily unavailable/,
		);
		const validation = mapPostzeeError(400, {
			statusCode: 400,
			message: ['prompt must be longer than or equal to 5 characters'],
		});
		assert.equal(validation.message, 'prompt must be longer than or equal to 5 characters');
	});

	it('keeps generation error codes and parameters', () => {
		const mapped = mapPostzeeError(400, {
			statusCode: 400,
			code: 'GEN_DURATION_INVALID',
			params: { allowed: '4, 6, 8' },
			message: 'Invalid Veo duration: 5. Use 4, 6 or 8 seconds.',
		});
		assert.equal(mapped.apiCode, 'GEN_DURATION_INVALID');
		assert.deepEqual(mapped.raw.params, { allowed: '4, 6, 8' });
		assert.match(mapped.message, /Use 4, 6 or 8 seconds/);
	});
});

describe('parseBody', () => {
	it('parses JSON sent as text or bytes', () => {
		assert.deepEqual(parseBody('{"id":"1"}'), { id: '1' });
		assert.deepEqual(parseBody(Buffer.from('[1]')), [1]);
		assert.equal(parseBody('hello'), 'hello');
		assert.deepEqual(parseBody({ a: 1 }), { a: 1 });
	});
});

describe('pathSegment', () => {
	it('encodes IDs typed by the user', () => {
		assert.equal(pathSegment(' abc '), 'abc');
		assert.equal(pathSegment('a/b?c'), 'a%2Fb%3Fc');
	});
});

describe('postzeeApiRequest', () => {
	it('uses the postzeeApi credential and returns the body', async () => {
		const { context, calls } = fakeContext(() => ok([{ id: 'c1' }]));
		const result = await postzeeApiRequest.call(context as never, 'GET', '/channels');
		assert.deepEqual(result, [{ id: 'c1' }]);
		assert.equal(calls[0].credential, 'postzeeApi');
		assert.equal(
			(calls[0].options.headers as Record<string, string>)['x-postzee-client'],
			'n8n-nodes-postzee/3.2.0',
		);
	});

	it('throws a PostzeeApiError with the status and Retry-After', async () => {
		const { context } = fakeContext(() =>
			fail(429, { message: 'Too Many Requests' }, { 'retry-after': '7' }),
		);
		await assert.rejects(
			postzeeApiRequest.call(context as never, 'GET', '/jobs/1/status', { itemIndex: 3 }),
			(error) => {
				assert.ok(error instanceof PostzeeApiError);
				assert.ok(error instanceof NodeApiError);
				assert.equal(error.statusCode, 429);
				assert.equal(error.retryAfterSeconds, 7);
				assert.equal(error.httpCode, '429');
				return true;
			},
		);
	});

	it('does not retry a failed POST', async () => {
		const { context, calls } = fakeContext(() => fail(503, { message: 'down' }));
		await assert.rejects(
			postzeeApiRequest.call(context as never, 'POST', '/generate-image', { body: { a: 1 } }),
		);
		assert.equal(calls.length, 1);
	});

	it('wraps network failures without leaking request details', async () => {
		const network = Object.assign(new Error('getaddrinfo ENOTFOUND api.postzee.app'), {
			code: 'ENOTFOUND',
			config: { headers: { Authorization: 'secret-key' } },
		});
		const { context } = fakeContext(() => network);
		await assert.rejects(postzeeApiRequest.call(context as never, 'GET', '/channels'), (error) => {
			assert.ok(error instanceof NodeApiError);
			assert.match(
				error.message,
				/Could not reach the Postzee API|connection cannot be established/,
			);
			assert.equal(JSON.stringify(error).includes('secret-key'), false);
			return true;
		});
	});

	it('never puts the API key in mapped errors', async () => {
		const { context } = fakeContext(() => fail(401, { msg: 'Invalid API key' }));
		await assert.rejects(postzeeApiRequest.call(context as never, 'GET', '/channels'), (error) => {
			assert.equal(JSON.stringify(error).toLowerCase().includes('authorization'), false);
			return true;
		});
	});
});
