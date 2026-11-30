import { expect } from 'vitest';
import type { IDataObject, IHttpRequestOptions, INode } from 'n8n-workflow';

export const fakeNode: INode = {
	id: 'node-1',
	name: 'Postzee',
	type: 'n8n-nodes-postzee.postzee',
	typeVersion: 2,
	position: [0, 0],
	parameters: {},
};

export interface RecordedCall {
	credential: string;
	options: IHttpRequestOptions;
}

export type Responder = (options: IHttpRequestOptions, call: number) => IDataObject | Error;

/** Builds a minimal n8n context whose HTTP helper answers with `responder`. */
export function fakeContext(responder: Responder, extra: IDataObject = {}) {
	const calls: RecordedCall[] = [];
	const context = {
		getNode: () => fakeNode,
		helpers: {
			async httpRequestWithAuthentication(credential: string, options: IHttpRequestOptions) {
				calls.push({ credential, options });
				const answer = responder(options, calls.length);
				if (answer instanceof Error) throw answer;
				return answer;
			},
		},
		...extra,
	};
	return { context, calls };
}

export const ok = (body: unknown, statusCode = 200): IDataObject => ({
	statusCode,
	headers: { 'content-type': 'application/json' },
	body: body as IDataObject,
});

export const fail = (
	statusCode: number,
	body: unknown,
	headers: IDataObject = {},
): IDataObject => ({
	statusCode,
	headers,
	body: body as IDataObject,
});

interface AssertApi {
	equal(actual: unknown, expected: unknown, message?: string): void;
	deepEqual(actual: unknown, expected: unknown, message?: string): void;
	ok(value: unknown, message?: string): asserts value;
	match(value: string, pattern: RegExp, message?: string): void;
	throws(fn: () => unknown): void;
	rejects(promise: Promise<unknown>, check?: RegExp | ((error: unknown) => boolean)): Promise<void>;
}

/** Small assert-style wrapper over vitest's expect, used by the tests. */
export const assert: AssertApi = {
	equal: (actual: unknown, expected: unknown, message?: string) =>
		expect(actual, message).toBe(expected),
	deepEqual: (actual: unknown, expected: unknown, message?: string) =>
		expect(actual, message).toEqual(expected),
	ok: (value: unknown, message?: string) => expect(value, message).toBeTruthy(),
	match: (value: string, pattern: RegExp, message?: string) =>
		expect(value, message).toMatch(pattern),
	throws: (fn: () => unknown) => expect(fn).toThrow(),
	async rejects(promise: Promise<unknown>, check?: RegExp | ((error: unknown) => boolean)) {
		let caught: unknown;
		try {
			await promise;
		} catch (error) {
			caught = error;
		}
		expect(caught, 'expected the promise to reject').toBeDefined();
		if (check instanceof RegExp) expect((caught as Error).message).toMatch(check);
		else if (check) expect(check(caught)).toBe(true);
	},
};
