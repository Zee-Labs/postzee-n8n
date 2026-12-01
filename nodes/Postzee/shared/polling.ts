import type { IDataObject } from 'n8n-workflow';
import { sleep } from 'n8n-workflow';
import { PostzeeApiError } from './transport';

export interface PollOptions {
	/** First wait before the first status check, in seconds. */
	initialDelaySeconds: number;
	/** Longest gap between two checks, in seconds. */
	maxIntervalSeconds: number;
	/** Total time to wait before giving up (the job keeps running in Postzee). */
	maxWaitSeconds: number;
	/** Growth factor of the gap between checks. */
	backoffFactor: number;
}

export const IMAGE_POLL: PollOptions = {
	initialDelaySeconds: 15,
	maxIntervalSeconds: 60,
	maxWaitSeconds: 10 * 60,
	backoffFactor: 1.5,
};

export const VIDEO_POLL: PollOptions = {
	initialDelaySeconds: 45,
	maxIntervalSeconds: 90,
	maxWaitSeconds: 20 * 60,
	backoffFactor: 1.5,
};

export interface PollResult {
	/** Last answer from Postzee. */
	status: IDataObject;
	/** True when the job reached a final state. */
	finished: boolean;
	/** Number of status requests made. */
	checks: number;
}

export interface PollDependencies {
	fetchStatus: () => Promise<IDataObject>;
	isFinished: (status: IDataObject) => boolean;
	sleepMs?: (ms: number) => Promise<void>;
	now?: () => number;
	isCancelled?: () => boolean;
}

/** Longest single sleep while waiting, so a cancelled execution stops within seconds. */
export const CANCEL_CHECK_MS = 5_000;

/** Next gap between checks: grows by the backoff factor up to the cap. */
export function nextInterval(current: number, options: PollOptions): number {
	return Math.min(
		Math.round(current * options.backoffFactor * 10) / 10,
		options.maxIntervalSeconds,
	);
}

/**
 * Polls a Postzee job until it reaches a final state or the wait time runs
 * out. The gap between checks grows (15 s, 22 s, 34 s ... up to the cap) and
 * a 429 answer waits for its Retry-After, so a long job costs only a few
 * requests against the API rate limit. Running out of time is not an error:
 * the job keeps running and the caller gets the last known status.
 */
export async function pollUntilFinished(
	options: PollOptions,
	deps: PollDependencies,
): Promise<PollResult> {
	const sleepMs = deps.sleepMs ?? (async (ms: number) => await sleep(ms));
	const now = deps.now ?? (() => Date.now());
	const deadline = now() + options.maxWaitSeconds * 1000;
	let interval = options.initialDelaySeconds;
	let wait = options.initialDelaySeconds;
	let checks = 0;
	let last: IDataObject = {};

	/** Sleeps for `ms`, in short slices when cancellation can be checked. Returns false when cancelled. */
	const pause = async (ms: number): Promise<boolean> => {
		if (!deps.isCancelled) {
			await sleepMs(ms);
			return true;
		}
		let left = ms;
		while (left > 0) {
			const slice = Math.min(left, CANCEL_CHECK_MS);
			await sleepMs(slice);
			left -= slice;
			if (deps.isCancelled()) return false;
		}
		return true;
	};

	while (true) {
		const remainingMs = deadline - now();
		if (remainingMs <= 0) break;
		if (!(await pause(Math.min(wait * 1000, remainingMs)))) break;

		checks++;
		// Settled without try/catch so the original error (already a
		// NodeApiError from the transport) reaches the caller untouched.
		const outcome = await deps.fetchStatus().then(
			(status) => ({ status, error: undefined as unknown }),
			(error: unknown) => ({ status: undefined, error }),
		);
		if (outcome.status === undefined) {
			const error = outcome.error;
			if (error instanceof PostzeeApiError && error.statusCode === 429) {
				wait = Math.max(error.retryAfterSeconds ?? interval, interval);
				continue;
			}
			throw error;
		}
		last = outcome.status;

		if (deps.isFinished(last)) {
			return { status: last, finished: true, checks };
		}
		interval = nextInterval(interval, options);
		wait = interval;
	}

	return { status: last, finished: false, checks };
}

const FINAL_JOB_STATUSES = new Set(['success', 'complete', 'completed', 'failed', 'error']);

export function isJobFinished(status: IDataObject): boolean {
	return FINAL_JOB_STATUSES.has(String(status.status ?? '').toLowerCase());
}

export function isJobFailed(status: IDataObject): boolean {
	const value = String(status.status ?? '').toLowerCase();
	return value === 'failed' || value === 'error';
}

const FINAL_AVATAR_STATUSES = new Set(['ready', 'partial', 'failed']);

export function isAvatarFinished(avatar: IDataObject): boolean {
	return FINAL_AVATAR_STATUSES.has(String(avatar.status ?? '').toLowerCase());
}
