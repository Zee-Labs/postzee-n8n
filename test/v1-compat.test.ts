/**
 * Replays parameter sets saved by workflows built with package 2.x (node
 * version 1) and checks that the current node sends the same request.
 *
 * test/fixtures/v1-replay.json was recorded by running the 2.1.0 node
 * (commit b60919a) on these parameter sets. Parameters are resolved the way
 * n8n does when it loads a workflow (NodeHelpers.getNodeParameters fills the
 * defaults of the visible parameters), so a changed default shows up here.
 */
import { describe, it } from 'vitest';
import type { IDataObject, IExecuteFunctions, INode, INodeParameters } from 'n8n-workflow';
import { NodeHelpers } from 'n8n-workflow';

import { Postzee } from '../nodes/Postzee/Postzee.node';
import { assert, fakeContext, fakeNode, ok } from './helpers';
import replay from './fixtures/v1-replay.json';

interface ReplayCase {
	label: string;
	stored: IDataObject;
	request: { method: string; url: string; qs?: IDataObject; body?: IDataObject };
}

const node = new Postzee();

/** Changes made on purpose in 3.0.0, applied to the 2.x request. */
function intendedChanges(entry: ReplayCase): ReplayCase['request'] {
	const request = JSON.parse(JSON.stringify(entry.request)) as ReplayCase['request'];
	const post = (request.body?.posts as IDataObject[] | undefined)?.[0];
	const settings = post?.settings as IDataObject | undefined;
	// Farcaster channels are reported by the API as "wrapcast".
	if (settings?.__type === 'farcaster') settings.__type = 'wrapcast';
	// HeyGen ignores the emotion; 3.0.0 stopped sending it.
	if (request.body && 'voiceEmotion' in request.body) delete request.body.voiceEmotion;
	// 3.2.0: only a scheduled post carries a date, and a picked date is the team
	// wall clock (the replay runs in a UTC workflow, so the picker's own "Z" goes).
	if (request.body && post) {
		if (request.body.type !== 'schedule') delete request.body.date;
		else request.body.date = String(request.body.date).replace(/Z$/, '');
	}
	return request;
}

function resolveParameters(stored: IDataObject): INodeParameters {
	const saved: INode = { ...fakeNode, typeVersion: 1, parameters: stored as INodeParameters };
	return (
		NodeHelpers.getNodeParameters(
			node.description.properties,
			saved.parameters,
			true,
			false,
			saved,
			node.description,
		) ?? {}
	);
}

describe('version 1 replays 2.x workflows unchanged', () => {
	for (const entry of replay as ReplayCase[]) {
		it(entry.label, async () => {
			const params = resolveParameters(entry.stored);
			const { context, calls } = fakeContext(() => ok({ ok: true }), {
				getInputData: () => [{ json: {} }],
				getNodeParameter: (name: string, _i: number, fallback?: unknown) =>
					params[name] === undefined ? fallback : params[name],
				getNode: () => ({ ...fakeNode, typeVersion: 1 }),
				getTimezone: () => 'UTC',
				continueOnFail: () => false,
			});
			const [items] = await node.execute.call(context as unknown as IExecuteFunctions);
			assert.deepEqual(items[0].json, { ok: true });
			assert.deepEqual(items[0].pairedItem, { item: 0 });

			assert.equal(calls.length, 1);
			const sent = calls[0].options;
			const expected = intendedChanges(entry as ReplayCase);
			assert.equal(sent.method, expected.method);
			assert.equal(sent.url, expected.url);
			assert.deepEqual(sent.qs, expected.qs);
			if (expected.body !== undefined) {
				const body = JSON.parse(JSON.stringify(sent.body)) as IDataObject;
				assert.deepEqual(body, expected.body);
			}
		});
	}
});
