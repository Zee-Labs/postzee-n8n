import { describe, it } from 'vitest';
import type { IDataObject } from 'n8n-workflow';

import {
	CANCEL_CHECK_MS,
	IMAGE_POLL,
	isAvatarFinished,
	isJobFailed,
	isJobFinished,
	nextInterval,
	pollUntilFinished,
} from '../nodes/Postzee/shared/polling';
import { PostzeeApiError, mapPostzeeError } from '../nodes/Postzee/shared/transport';
import { assert, fakeNode } from './helpers';

function clock() {
	let now = 0;
	const sleeps: number[] = [];
	return {
		now: () => now,
		sleepMs: async (ms: number) => {
			sleeps.push(ms);
			now += ms;
		},
		sleeps,
	};
}

describe('pollUntilFinished', () => {
	it('waits with a growing gap and stops at the final status', async () => {
		const c = clock();
		const answers: IDataObject[] = [
			{ status: 'processing' },
			{ status: 'processing' },
			{ status: 'processing' },
			{ status: 'success', medias: [{ id: 'm1', path: 'https://cdn/x.png' }] },
		];
		let calls = 0;
		const result = await pollUntilFinished(IMAGE_POLL, {
			fetchStatus: async () => answers[calls++],
			isFinished: isJobFinished,
			now: c.now,
			sleepMs: c.sleepMs,
		});
		assert.equal(result.finished, true);
		assert.equal(result.checks, 4);
		assert.deepEqual(c.sleeps, [15000, 22500, 33800, 50700]);
	});

	it('caps the gap', () => {
		let interval = IMAGE_POLL.initialDelaySeconds;
		for (let n = 0; n < 20; n++) interval = nextInterval(interval, IMAGE_POLL);
		assert.equal(interval, IMAGE_POLL.maxIntervalSeconds);
	});

	it('keeps the number of checks low for a long job', async () => {
		const c = clock();
		const result = await pollUntilFinished(IMAGE_POLL, {
			fetchStatus: async () => ({ status: 'processing' }),
			isFinished: isJobFinished,
			now: c.now,
			sleepMs: c.sleepMs,
		});
		assert.equal(result.finished, false);
		// 10 minutes of waiting must stay well under the API's hourly budget.
		assert.ok(result.checks <= 14, `made ${result.checks} checks`);
	});

	it('waits for Retry-After on 429 and then continues', async () => {
		const c = clock();
		let calls = 0;
		const result = await pollUntilFinished(IMAGE_POLL, {
			fetchStatus: async () => {
				calls++;
				if (calls === 1) {
					throw new PostzeeApiError(fakeNode, mapPostzeeError(429, {}, { 'retry-after': '120' }));
				}
				return { status: 'success' };
			},
			isFinished: isJobFinished,
			now: c.now,
			sleepMs: c.sleepMs,
		});
		assert.equal(result.finished, true);
		assert.deepEqual(c.sleeps, [15000, 120000]);
	});

	it('passes other errors through untouched', async () => {
		const c = clock();
		const notFound = new PostzeeApiError(
			fakeNode,
			mapPostzeeError(404, { message: 'Job not found' }),
		);
		await assert.rejects(
			pollUntilFinished(IMAGE_POLL, {
				fetchStatus: async () => {
					throw notFound;
				},
				isFinished: isJobFinished,
				now: c.now,
				sleepMs: c.sleepMs,
			}),
			(error) => error === notFound,
		);
	});

	it('stops when the execution is cancelled', async () => {
		const c = clock();
		let calls = 0;
		const result = await pollUntilFinished(IMAGE_POLL, {
			fetchStatus: async () => {
				calls++;
				return { status: 'processing' };
			},
			isFinished: isJobFinished,
			isCancelled: () => true,
			now: c.now,
			sleepMs: c.sleepMs,
		});
		assert.equal(calls, 0);
		assert.equal(result.finished, false);
	});
});

describe('cancellation', () => {
	it('stops within one slice when the execution is cancelled mid-wait', async () => {
		const c = clock();
		let cancelled = false;
		let calls = 0;
		const result = await pollUntilFinished(IMAGE_POLL, {
			fetchStatus: async () => {
				calls++;
				cancelled = true;
				return { status: 'processing' };
			},
			isFinished: isJobFinished,
			isCancelled: () => cancelled,
			now: c.now,
			sleepMs: c.sleepMs,
		});
		assert.equal(calls, 1);
		assert.equal(result.finished, false);
		// First wait (15 s) in 5 s slices, then one slice of the next wait.
		assert.deepEqual(c.sleeps, [5000, 5000, 5000, 5000]);
		assert.ok(Math.max(...c.sleeps) <= CANCEL_CHECK_MS);
	});
});

describe('status helpers', () => {
	it('recognises final job and avatar states', () => {
		assert.equal(isJobFinished({ status: 'processing' }), false);
		assert.equal(isJobFinished({ status: 'success' }), true);
		assert.equal(isJobFinished({ status: 'complete' }), true);
		assert.equal(isJobFinished({ status: 'failed' }), true);
		assert.equal(isJobFailed({ status: 'failed' }), true);
		assert.equal(isJobFailed({ status: 'success' }), false);
		assert.equal(isAvatarFinished({ status: 'generating' }), false);
		assert.equal(isAvatarFinished({ status: 'partial' }), true);
	});
});
