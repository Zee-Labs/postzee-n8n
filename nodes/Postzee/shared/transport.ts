import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INode,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { version as PACKAGE_VERSION } from '../../../package.json';

export const POSTZEE_API_BASE_URL = 'https://api.postzee.app/public/v1';
export const POSTZEE_APP_URL = 'https://postzee.app';
export const POSTZEE_BILLING_URL = 'https://postzee.app/billing';
export const POSTZEE_DOCS_URL = 'https://docs.postzee.app/integrations/n8n/overview';

/**
 * Sent on every request so Postzee knows which client and version wrote a
 * date: from 3.2.0 the node sends team wall clocks and `+00:00` for UTC, never
 * a bare `Z`. Older versions (no header) keep their legacy reading.
 */
export const POSTZEE_CLIENT_HEADER = 'x-postzee-client';
export const POSTZEE_CLIENT = `n8n-nodes-postzee/${PACKAGE_VERSION}`;

/** Requests to the API never wait longer than this (uploads get more time). */
const DEFAULT_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

export type PostzeeContext = IExecuteFunctions | ILoadOptionsFunctions;

export interface PostzeeRequestOptions {
	body?: IDataObject | IDataObject[] | Buffer;
	qs?: IDataObject;
	headers?: IDataObject;
	/** Item the request belongs to, shown next to the error in the editor. */
	itemIndex?: number;
	/** Longer timeout for file uploads. */
	isUpload?: boolean;
}

export interface PostzeeResponse {
	statusCode: number;
	headers: IDataObject;
	body: unknown;
}

/**
 * Error raised for a non-2xx Postzee answer. Carries the HTTP status and the
 * Retry-After delay (seconds) so callers such as the job poller can back off
 * without parsing messages.
 */
export class PostzeeApiError extends NodeApiError {
	readonly statusCode: number;

	readonly retryAfterSeconds?: number;

	readonly apiCode?: string;

	constructor(node: INode, mapped: MappedPostzeeError, itemIndex?: number) {
		super(node, mapped.raw, {
			message: mapped.message,
			description: mapped.description,
			httpCode: String(mapped.statusCode),
			itemIndex,
		});
		this.statusCode = mapped.statusCode;
		this.retryAfterSeconds = mapped.retryAfterSeconds;
		this.apiCode = mapped.apiCode;
	}
}

export interface MappedPostzeeError {
	statusCode: number;
	message: string;
	description: string;
	retryAfterSeconds?: number;
	apiCode?: string;
	/** Sanitised payload attached to the n8n error (never contains request headers). */
	raw: JsonObject;
}

function asObject(value: unknown): IDataObject | undefined {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? (value as IDataObject)
		: undefined;
}

function headerValue(headers: IDataObject | undefined, name: string): string | undefined {
	if (!headers) return undefined;
	const wanted = name.toLowerCase();
	for (const [key, value] of Object.entries(headers)) {
		if (key.toLowerCase() === wanted) {
			if (Array.isArray(value)) return value.length ? String(value[0]) : undefined;
			return value === undefined || value === null ? undefined : String(value);
		}
	}
	return undefined;
}

/**
 * Parses a Retry-After header (delta seconds or HTTP date). Returns whole
 * seconds, at least 1, or undefined when absent or unreadable.
 */
export function parseRetryAfter(
	value: string | undefined,
	now: number = Date.now(),
): number | undefined {
	if (value === undefined || value === '') return undefined;
	const trimmed = value.trim();
	if (/^\d+(\.\d+)?$/.test(trimmed)) {
		return Math.max(1, Math.ceil(Number(trimmed)));
	}
	const date = Date.parse(trimmed);
	if (Number.isNaN(date)) return undefined;
	return Math.max(1, Math.ceil((date - now) / 1000));
}

/** Extracts the human readable message Postzee put in an error body. */
export function extractApiMessage(body: unknown): string | undefined {
	if (typeof body === 'string') {
		const text = body.trim();
		return text && !text.startsWith('<') ? text.slice(0, 500) : undefined;
	}
	const obj = asObject(body);
	if (!obj) return undefined;
	const candidates = [obj.message, obj.msg, obj.error_description, obj.error];
	for (const candidate of candidates) {
		if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
		if (Array.isArray(candidate) && candidate.length) {
			return candidate.map((entry) => String(entry)).join('; ');
		}
		const nested = asObject(candidate);
		if (nested && typeof nested.message === 'string') return nested.message;
	}
	return undefined;
}

function extractApiCode(body: unknown): string | undefined {
	const obj = asObject(body);
	if (!obj) return undefined;
	if (typeof obj.code === 'string') return obj.code;
	const nested = asObject(obj.message);
	if (nested && typeof nested.code === 'string') return nested.code;
	if (typeof obj.error === 'string' && /^[a-z_]+$/.test(obj.error)) return obj.error;
	return undefined;
}

/**
 * Maps a Postzee error answer to a clear message and hint. Pure function so it
 * can be unit tested without n8n.
 */
export function mapPostzeeError(
	statusCode: number,
	body: unknown,
	headers?: IDataObject,
): MappedPostzeeError {
	const apiMessage = extractApiMessage(body);
	const apiCode = extractApiCode(body);
	const retryAfterSeconds = parseRetryAfter(headerValue(headers, 'retry-after'));
	let message: string;
	let description: string;

	if (apiCode === 'INSUFFICIENT_CREDITS' || /insufficient credits/i.test(apiMessage ?? '')) {
		message = 'Not enough Postzee credits for this generation';
		description = `Buy credits or upgrade your plan at ${POSTZEE_BILLING_URL}. No credits were charged for this request.`;
	} else if (statusCode === 401) {
		if (/subscription/i.test(apiMessage ?? '')) {
			message = 'Your Postzee team has no active subscription';
			description = `The public API needs an active plan. Choose one at ${POSTZEE_BILLING_URL}.`;
		} else {
			message = 'Postzee rejected the API key';
			description =
				'Check the API key in the Postzee credential. You can copy or rotate it in Postzee under Settings > API & MCP.';
		}
	} else if (statusCode === 402) {
		message = 'Your Postzee plan limit was reached';
		description = `${apiMessage ?? 'Upgrade your plan to continue.'} Manage your plan at ${POSTZEE_BILLING_URL}.`;
	} else if (statusCode === 403) {
		message = 'This action is not allowed for your Postzee team';
		description =
			apiMessage ?? 'The feature may be disabled for your plan or your account may be restricted.';
	} else if (statusCode === 404) {
		message = 'The requested Postzee resource was not found';
		description = apiMessage ?? 'Check the ID. It may have been deleted or belong to another team.';
	} else if (statusCode === 409 && apiCode === 'post_published') {
		message = 'This post is already live on the social network';
		description =
			'Postzee never deletes posts from the social networks. To remove it from Postzee only (it stays live on the network), turn on "Remove From Calendar Only (Published Posts)" in Post > Delete (node version 2 and later).';
	} else if (statusCode === 409 && apiCode === 'post_publishing') {
		message = 'This post is being published right now';
		description = 'Try again in a minute.';
	} else if (statusCode === 406) {
		message = 'This option is not available on your current Postzee plan';
		description = apiMessage ?? `See ${POSTZEE_BILLING_URL}.`;
	} else if (statusCode === 413) {
		message = 'The file is too large for Postzee';
		description = apiMessage ?? 'Images can be up to 25 MB and videos up to 500 MB.';
	} else if (statusCode === 415) {
		message = 'Postzee does not accept this file type';
		description = apiMessage ?? 'Accepted: JPG, PNG, WEBP, GIF, MP4, MOV and WEBM.';
	} else if (statusCode === 429) {
		message = 'Too many requests to the Postzee API';
		description = retryAfterSeconds
			? `Postzee asks to wait ${retryAfterSeconds} seconds before trying again.`
			: 'Wait a little and try again. Lower the polling frequency or the number of items per run.';
	} else if (statusCode >= 500) {
		message = 'The Postzee API is temporarily unavailable';
		description = apiMessage
			? `Postzee answered: ${apiMessage}. Try again in a few minutes.`
			: 'Try again in a few minutes.';
	} else {
		message = apiMessage ?? `Postzee answered with HTTP ${statusCode}`;
		description = 'Check the parameters of this operation.';
	}

	const raw: JsonObject = {
		message: apiMessage ?? message,
		httpCode: String(statusCode),
	};
	if (apiCode) raw.code = apiCode;
	const bodyObj = asObject(body);
	if (bodyObj) {
		// Keep only the safe, user-facing parts of the answer.
		for (const key of ['params', 'detail', 'url', 'maxBytes', 'gotBytes', 'publishedChannels'] as const) {
			if (bodyObj[key] !== undefined) raw[key] = bodyObj[key] as JsonObject[keyof JsonObject];
		}
	}

	return { statusCode, message, description, retryAfterSeconds, apiCode, raw };
}

/** Parses a body that arrived as text or bytes (multipart uploads are sent with json: false). */
export function parseBody(body: unknown): unknown {
	let text: string | undefined;
	if (Buffer.isBuffer(body)) text = body.toString('utf8');
	else if (typeof body === 'string') text = body;
	if (text === undefined) return body;
	const trimmed = text.trim();
	if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
		try {
			return JSON.parse(trimmed) as unknown;
		} catch {
			return text;
		}
	}
	return text;
}

function toResponse(raw: unknown): PostzeeResponse {
	const obj = asObject(raw) ?? {};
	return {
		statusCode: typeof obj.statusCode === 'number' ? obj.statusCode : 200,
		headers: asObject(obj.headers) ?? {},
		body: parseBody(obj.body),
	};
}

/**
 * Builds the HTTP options for a Postzee call. Exported for tests.
 */
export function buildRequestOptions(
	method: IHttpRequestMethods,
	endpoint: string,
	options: PostzeeRequestOptions = {},
): IHttpRequestOptions {
	const request: IHttpRequestOptions = {
		baseURL: POSTZEE_API_BASE_URL,
		url: endpoint,
		method,
		json: !Buffer.isBuffer(options.body),
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		timeout: options.isUpload ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS,
		headers: {
			Accept: 'application/json',
			...(options.headers ?? {}),
			[POSTZEE_CLIENT_HEADER]: POSTZEE_CLIENT,
		},
	};
	if (options.body !== undefined && method !== 'GET' && method !== 'DELETE') {
		request.body = options.body as IHttpRequestOptions['body'];
	}
	if (options.qs && Object.keys(options.qs).length) {
		request.qs = options.qs;
	}
	return request;
}

/** Encodes one path segment (IDs typed by the user can contain anything). */
export function pathSegment(value: string): string {
	return encodeURIComponent(String(value).trim());
}

/**
 * Calls the Postzee public API with the credential's API key.
 *
 * Never retries on its own: generation endpoints spend credits, so a retry
 * belongs to the user (the node's "Retry On Fail" setting). HTTP errors become
 * a PostzeeApiError with a clear message; network failures a NodeApiError.
 */
export async function postzeeApiRequest(
	this: PostzeeContext,
	method: IHttpRequestMethods,
	endpoint: string,
	options: PostzeeRequestOptions = {},
): Promise<unknown> {
	const request = buildRequestOptions(method, endpoint, options);
	let response: PostzeeResponse;
	try {
		response = toResponse(
			await this.helpers.httpRequestWithAuthentication.call(this, 'postzeeApi', request),
		);
	} catch (error) {
		const cause = error as { message?: string; code?: string };
		throw new NodeApiError(
			this.getNode(),
			{ message: cause.message ?? 'Request failed', code: cause.code ?? null } as JsonObject,
			{
				message: 'Could not reach the Postzee API',
				description: `${cause.message ?? 'No answer from the server'}. Check the connection of your n8n instance to ${POSTZEE_API_BASE_URL}.`,
				itemIndex: options.itemIndex,
			},
		);
	}

	if (response.statusCode >= 200 && response.statusCode < 300) {
		return response.body;
	}

	throw new PostzeeApiError(
		this.getNode(),
		mapPostzeeError(response.statusCode, response.body, response.headers),
		options.itemIndex,
	);
}
