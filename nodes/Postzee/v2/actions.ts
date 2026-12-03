import type { IDataObject, IExecuteFunctions, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import {
	buildCreatePostBody,
	buildPlatformSettings,
	isPostableMediaPath,
	readScheduleDate,
	splitList,
	toMediaList,
	toUtcIso,
	type ContentEntry,
	type ParamGetter,
} from '../shared/posts';
import {
	IMAGE_POLL,
	VIDEO_POLL,
	isAvatarFinished,
	isJobFailed,
	isJobFinished,
	pollUntilFinished,
	type PollOptions,
} from '../shared/polling';
import { pathSegment, postzeeApiRequest } from '../shared/transport';
import {
	MAX_IMAGE_BYTES,
	MAX_VIDEO_BYTES,
	buildMultipartBody,
	resolveUploadType,
	safeFileName,
} from '../shared/upload';

type Ctx = IExecuteFunctions;

const AVATAR_POLL: PollOptions = {
	initialDelaySeconds: 20,
	maxIntervalSeconds: 45,
	maxWaitSeconds: 10 * 60,
	backoffFactor: 1.5,
};

function toObjects(value: unknown): IDataObject[] {
	if (Array.isArray(value)) return value.map((entry) => (entry ?? {}) as IDataObject);
	if (value === undefined || value === null || value === '') return [{ success: true }];
	if (typeof value === 'object') return [value as IDataObject];
	return [{ result: value as string | number | boolean }];
}

/** Whether to simplify the answer: only nodes of version 2.1 or later have the switch. */
function wantsSimplify(this: Ctx, i: number): boolean {
	if (this.getNode().typeVersion < 2.1) return false;
	return this.getNodeParameter('simplify', i, true) === true;
}

/** The fields of a post most workflows need, flat. */
export function simplifyPost(post: IDataObject): IDataObject {
	const channel = (post.channel ?? {}) as IDataObject;
	return {
		id: post.id,
		state: post.state,
		publishDate: post.publishDate,
		content: post.content,
		releaseURL: post.releaseURL ?? null,
		errorMessage: post.errorMessage ?? null,
		group: post.group,
		channelId: channel.id ?? null,
		channelName: channel.name ?? null,
		platform: channel.platform ?? null,
		// The date as Postzee reads it (team wall clock, time zone, label), as sent.
		...(post.scheduledFor !== undefined ? { scheduledFor: post.scheduledFor } : {}),
	};
}

/** The fields of an avatar most workflows need, with the picture URLs as a flat list. */
export function simplifyAvatar(avatar: IDataObject): IDataObject {
	const images = Array.isArray(avatar.images) ? (avatar.images as IDataObject[]) : [];
	return {
		id: avatar.id,
		name: avatar.name,
		status: avatar.status,
		renderStyle: avatar.renderStyle,
		gender: avatar.gender ?? null,
		ageRange: avatar.ageRange ?? null,
		aspectRatio: avatar.aspectRatio,
		coverUrl: avatar.coverUrl ?? null,
		imageUrls: images
			.map((image) => image.url)
			.filter((url): url is string => typeof url === 'string' && url !== ''),
		createdAt: avatar.createdAt,
	};
}

function limitResults(this: Ctx, list: IDataObject[], i: number): IDataObject[] {
	const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
	if (returnAll) return list;
	const limit = this.getNodeParameter('limit', i, 50) as number;
	return list.slice(0, limit);
}

function requireText(
	this: Ctx,
	value: string,
	label: string,
	i: number,
	min = 1,
	max?: number,
): string {
	const text = (value ?? '').trim();
	if (text.length < min) {
		throw new NodeOperationError(
			this.getNode(),
			min > 1 ? `${label} needs at least ${min} characters` : `${label} is required`,
			{ itemIndex: i },
		);
	}
	if (max !== undefined && text.length > max) {
		throw new NodeOperationError(this.getNode(), `${label} can have at most ${max} characters`, {
			itemIndex: i,
		});
	}
	return text;
}

function parseJsonOption(this: Ctx, value: unknown, label: string, i: number): IDataObject {
	if (value === undefined || value === null || value === '') return {};
	if (typeof value === 'object' && !Array.isArray(value)) return value as IDataObject;
	if (typeof value === 'string') {
		try {
			const parsed = JSON.parse(value) as unknown;
			if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
				return parsed as IDataObject;
		} catch {
			// handled below
		}
	}
	throw new NodeOperationError(this.getNode(), `${label} must be a JSON object`, { itemIndex: i });
}

/** Value of a resource locator ("From list" or "By ID"), or of a plain string from older workflows. */
export function locatorValue(value: unknown): string {
	if (value && typeof value === 'object' && 'value' in (value as IDataObject)) {
		const inner = (value as IDataObject).value;
		return inner === undefined || inner === null ? '' : String(inner).trim();
	}
	return value === undefined || value === null ? '' : String(value).trim();
}

function readLocator(this: Ctx, name: string, label: string, i: number): string {
	const value = this.getNodeParameter(name, i, '', { extractValue: true }) as unknown;
	return requireText.call(this, locatorValue(value), label, i);
}

/** Reads a dateTime parameter (string or Luxon DateTime from an expression). */
function readDate(this: Ctx, name: string, i: number): string {
	const raw = this.getNodeParameter(name, i, '') as unknown;
	let text = '';
	if (typeof raw === 'string') text = raw;
	else if (raw && typeof (raw as { toISO?: () => string }).toISO === 'function') {
		text = (raw as { toISO: () => string }).toISO();
	} else if (raw instanceof Date) text = raw.toISOString();
	if (!text) {
		throw new NodeOperationError(this.getNode(), `The parameter "${name}" is required`, {
			itemIndex: i,
			description:
				name === 'startDate' || name === 'endDate'
					? 'Set Start Date and End Date, or add the Day filter.'
					: undefined,
		});
	}
	try {
		return toUtcIso(text, this.getTimezone());
	} catch {
		throw new NodeOperationError(this.getNode(), `"${text}" is not a valid date`, { itemIndex: i });
	}
}

/** Reads the optional Day filter (YYYY-MM-DD, a day in the team's time zone). */
function readDay(this: Ctx, value: unknown, i: number): string {
	let text = '';
	if (typeof value === 'string') text = value.trim();
	else if (value && typeof (value as { toISODate?: () => string }).toISODate === 'function') {
		text = (value as { toISODate: () => string }).toISODate();
	}
	if (!text) return '';
	// The date picker of older n8n versions adds a time: only the day counts.
	const match = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/.exec(text);
	if (!match) {
		throw new NodeOperationError(this.getNode(), `"${text}" is not a valid day`, {
			itemIndex: i,
			description: 'Use the format YYYY-MM-DD, for example 2027-01-15.',
		});
	}
	return match[1];
}

function isCancelled(this: Ctx): boolean {
	const getSignal = (this as { getExecutionCancelSignal?: () => AbortSignal | undefined })
		.getExecutionCancelSignal;
	return typeof getSignal === 'function' ? getSignal.call(this)?.aborted === true : false;
}

/** Adds `mediaId` / `mediaUrl` shortcuts for the first finished media. */
function withMediaShortcuts(status: IDataObject): IDataObject {
	const medias = Array.isArray(status.medias) ? (status.medias as IDataObject[]) : [];
	if (!medias.length) return status;
	return { ...status, mediaId: medias[0].id, mediaUrl: medias[0].path };
}

async function waitForJob(
	this: Ctx,
	jobId: string,
	poll: PollOptions,
	maxWaitMinutes: number,
	i: number,
): Promise<IDataObject> {
	const result = await pollUntilFinished(
		{ ...poll, maxWaitSeconds: Math.max(1, maxWaitMinutes) * 60 },
		{
			fetchStatus: async () =>
				(await postzeeApiRequest.call(this, 'GET', `/jobs/${pathSegment(jobId)}/status`, {
					itemIndex: i,
				})) as IDataObject,
			isFinished: isJobFinished,
			isCancelled: () => isCancelled.call(this),
		},
	);

	if (result.finished && isJobFailed(result.status)) {
		const reason = result.status.error ? String(result.status.error) : 'unknown reason';
		throw new NodeOperationError(
			this.getNode(),
			`Postzee could not finish the generation: ${reason}`,
			{
				itemIndex: i,
				description: `Job ID: ${jobId}. Postzee returns the credits of generations it could not finish. Check the prompt and options, then run the node again.`,
			},
		);
	}

	const status = withMediaShortcuts(result.status);
	return result.finished
		? status
		: {
				jobId,
				...status,
				waitTimedOut: true,
				note: 'Still processing. Check it later with Job > Get Status.',
			};
}

// ── Post ─────────────────────────────────────────────────────────────────────

/**
 * TikTok rules of node version 2.1, as in the Postzee app: the creator picks the
 * privacy (no default), commercial content is disclosed as "Your Brand",
 * "Branded Content" or both, and branded content cannot be private. Returns a
 * parameter reader where the brand switches are off unless disclosure is on.
 */
function checkTikTokCompliance(this: Ctx, get: ParamGetter, i: number): ParamGetter {
	const privacy = String(get('tiktokPrivacy', '') ?? '').trim();
	if (!privacy) {
		throw new NodeOperationError(
			this.getNode(),
			"Choose who can watch the video in 'TikTok Privacy'",
			{
				itemIndex: i,
				description:
					'TikTok requires the creator to choose the audience of every post, so this field has no default.',
			},
		);
	}
	const disclose = get('tiktokDisclose', false) === true;
	const ownBrand = disclose && get('tiktokOwnBrand', false) === true;
	const branded = disclose && get('tiktokBrandedContent', false) === true;
	if (disclose && !ownBrand && !branded) {
		throw new NodeOperationError(
			this.getNode(),
			'You need to indicate if your content promotes yourself, a third party, or both',
			{
				itemIndex: i,
				description:
					"'Disclose Commercial Content' is on: turn on 'Your Brand', 'Branded Content' or both, or turn disclosure off.",
			},
		);
	}
	if (branded && privacy === 'SELF_ONLY') {
		throw new NodeOperationError(this.getNode(), 'Branded content cannot be private on TikTok', {
			itemIndex: i,
			description: 'Choose another \'TikTok Privacy\' than "Only Me" for branded content.',
		});
	}
	return (name, fallback) => {
		if (name === 'tiktokOwnBrand') return ownBrand;
		if (name === 'tiktokBrandedContent') return branded;
		return get(name, fallback);
	};
}

async function postCreate(this: Ctx, i: number): Promise<IDataObject[]> {
	const platform = this.getNodeParameter('platform', i) as string;
	const channelId = readLocator.call(this, 'channelId', 'Channel', i);
	const postType = this.getNodeParameter('postType', i) as 'now' | 'schedule' | 'draft';
	const content = this.getNodeParameter('content', i, '') as string;
	const mediaParam = this.getNodeParameter('media', i, {}) as IDataObject;
	const options = this.getNodeParameter('options', i, {}) as IDataObject;

	const media = toMediaList(mediaParam.items);
	if (media.some((entry) => !entry.id || !entry.path)) {
		throw new NodeOperationError(this.getNode(), 'Every media needs both its ID and its URL', {
			itemIndex: i,
		});
	}
	if (!content.trim() && !media.length) {
		throw new NodeOperationError(this.getNode(), 'Add some content or at least one media', {
			itemIndex: i,
		});
	}

	const entries: ContentEntry[] = [{ content, media }];
	const thread = (options.thread as IDataObject | undefined)?.messages;
	if (Array.isArray(thread)) {
		for (const message of thread as IDataObject[]) {
			const pairs = splitList(message.media).map((pair) => {
				const [id, ...rest] = pair.split('|');
				return { id: (id ?? '').trim(), path: rest.join('|').trim() };
			});
			if (pairs.some((pair) => !pair.id || !pair.path)) {
				throw new NodeOperationError(this.getNode(), 'Thread media must be written as "ID|URL"', {
					itemIndex: i,
				});
			}
			if (String(message.content ?? '').trim() || pairs.length) {
				entries.push({ content: String(message.content ?? ''), media: pairs });
			}
		}
	}

	const unsupported = entries
		.flatMap((entry) => entry.media)
		.find((entry) => !isPostableMediaPath(entry.path));
	if (unsupported) {
		throw new NodeOperationError(
			this.getNode(),
			`The 'Media URL' "${unsupported.path}" cannot be attached to a post`,
			{
				itemIndex: i,
				description:
					'Posts accept media URLs ending in .png, .jpg, .jpeg, .gif, .webp, .mp4, .mov or .webm (any letter case; a query string after the extension is ignored).',
			},
		);
	}

	const getParam = (name: string, fallback: unknown) => this.getNodeParameter(name, i, fallback);
	const settings: IDataObject = {
		...buildPlatformSettings(
			platform,
			platform === 'tiktok' && this.getNode().typeVersion >= 2.1
				? checkTikTokCompliance.call(this, getParam, i)
				: getParam,
		),
		...parseJsonOption.call(this, options.extraSettings, 'Extra Settings (JSON)', i),
		__type: platform,
	};
	if (platform === 'tiktok' && this.getNode().typeVersion >= 2.1) {
		// Extra Settings (JSON) cannot bypass the TikTok rules checked above.
		checkTikTokCompliance.call(
			this,
			(name, fallback) => {
				if (name === 'tiktokPrivacy') return settings.privacy_level;
				if (name === 'tiktokDisclose') {
					return settings.brand_organic_toggle === true || settings.brand_content_toggle === true;
				}
				if (name === 'tiktokOwnBrand') return settings.brand_organic_toggle === true;
				if (name === 'tiktokBrandedContent') return settings.brand_content_toggle === true;
				return fallback;
			},
			i,
		);
	}

	const body = buildCreatePostBody({
		type: postType,
		date: postType === 'schedule' ? readScheduleDate.call(this, 'date', i) : undefined,
		channelId,
		settings,
		entries,
		shortLink: options.shortLink === true,
		tags: splitList(options.tags),
		group:
			typeof options.group === 'string' && options.group.trim() ? options.group.trim() : undefined,
	});

	return toObjects(await postzeeApiRequest.call(this, 'POST', '/posts', { body, itemIndex: i }));
}

async function postGetAll(this: Ctx, i: number): Promise<IDataObject[]> {
	const filters = this.getNodeParameter('filters', i, {}) as IDataObject;
	const day = readDay.call(this, filters.day, i);
	// A day asks Postzee for the posts of that day in the team's time zone; the
	// period is then not needed.
	const qs: IDataObject = day
		? { day }
		: {
				startDate: readDate.call(this, 'startDate', i),
				endDate: readDate.call(this, 'endDate', i),
			};
	if (filters.customer) qs.customer = filters.customer;
	const response = (await postzeeApiRequest.call(this, 'GET', '/posts', {
		qs,
		itemIndex: i,
	})) as IDataObject;
	const posts = Array.isArray(response?.posts) ? (response.posts as IDataObject[]) : [];
	const limited = limitResults.call(this, posts, i);
	return wantsSimplify.call(this, i) ? limited.map(simplifyPost) : limited;
}

async function postAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation === 'create') return await postCreate.call(this, i);
	if (operation === 'getAll') return await postGetAll.call(this, i);

	const postId = pathSegment(
		requireText.call(this, this.getNodeParameter('postId', i) as string, 'Post ID', i),
	);
	if (operation === 'get') {
		return toObjects(
			await postzeeApiRequest.call(this, 'GET', `/posts/${postId}`, { itemIndex: i }),
		);
	}
	if (operation === 'getTrialResults') {
		return toObjects(
			await postzeeApiRequest.call(this, 'GET', `/posts/${postId}/trial-results`, { itemIndex: i }),
		);
	}
	if (operation === 'delete') {
		// On by default, like the API: a published post leaves the Postzee
		// calendar only. Off: the API refuses it (409 post_published).
		const calendarOnly = this.getNodeParameter('removeFromCalendarOnly', i, true) !== false;
		const response = await postzeeApiRequest.call(this, 'DELETE', `/posts/${postId}`, {
			itemIndex: i,
			qs: { removeFromCalendarOnly: calendarOnly ? 'true' : 'false' },
		});
		const result = toObjects(response)[0];
		return [{ ...result, success: true, deleted: true, postId: decodeURIComponent(postId) }];
	}
	throw new NodeOperationError(this.getNode(), `Unknown post operation "${operation}"`, {
		itemIndex: i,
	});
}

// ── Channel / Customer ───────────────────────────────────────────────────────

async function channelAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation === 'getAll') {
		const filters = this.getNodeParameter('filters', i, {}) as IDataObject;
		let channels = toObjects(
			await postzeeApiRequest.call(this, 'GET', '/channels', { itemIndex: i }),
		);
		if (typeof filters.platform === 'string' && filters.platform.trim()) {
			const platform = filters.platform.trim().toLowerCase();
			channels = channels.filter((channel) => String(channel.platform).toLowerCase() === platform);
		}
		if (filters.includeDisabled === false) {
			channels = channels.filter((channel) => channel.disabled !== true);
		}
		return limitResults.call(this, channels, i);
	}
	const channelId = pathSegment(readLocator.call(this, 'channelId', 'Channel', i));
	if (operation === 'get') {
		return toObjects(
			await postzeeApiRequest.call(this, 'GET', `/channels/${channelId}`, { itemIndex: i }),
		);
	}
	if (operation === 'getFreeSlot') {
		const response = (await postzeeApiRequest.call(this, 'GET', `/find-slot/${channelId}`, {
			itemIndex: i,
		})) as IDataObject;
		// `date` is the slot in UTC without an offset (deprecated). From 3.2.0 a
		// date without an offset is read in the team's time zone, so mapping it
		// into Post > Create would move the post. Return the same UTC moment with
		// its "Z" instead (Create sends it as +00:00, the exact instant); `local`
		// is the team wall clock to use.
		const slot: IDataObject = { ...response };
		if (typeof response.utc === 'string' && response.utc) slot.date = response.utc;
		return [{ channelId: decodeURIComponent(channelId), ...slot }];
	}
	throw new NodeOperationError(this.getNode(), `Unknown channel operation "${operation}"`, {
		itemIndex: i,
	});
}

async function customerAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation !== 'getAll') {
		throw new NodeOperationError(this.getNode(), `Unknown customer operation "${operation}"`, {
			itemIndex: i,
		});
	}
	const response = await postzeeApiRequest.call(this, 'GET', '/customers', { itemIndex: i });
	return limitResults.call(this, Array.isArray(response) ? (response as IDataObject[]) : [], i);
}

// ── Media ────────────────────────────────────────────────────────────────────

async function mediaUpload(this: Ctx, i: number): Promise<IDataObject[]> {
	const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
	const binary = this.helpers.assertBinaryData(i, binaryPropertyName);
	const type = resolveUploadType(binary.mimeType, binary.fileName);
	if (!type) {
		throw new NodeOperationError(
			this.getNode(),
			`Postzee does not accept "${binary.mimeType || 'unknown'}" files`,
			{ itemIndex: i, description: 'Accepted: JPG, PNG, WEBP, GIF, MP4, MOV and WEBM.' },
		);
	}
	const data = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
	const maxBytes = type.kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
	if (data.length > maxBytes) {
		throw new NodeOperationError(
			this.getNode(),
			`The file is too large (${Math.ceil(data.length / 1024 / 1024)} MB)`,
			{ itemIndex: i, description: 'Images can be up to 25 MB and videos up to 500 MB.' },
		);
	}
	const multipart = buildMultipartBody(data, safeFileName(binary.fileName, type.mime), type.mime);
	const response = await postzeeApiRequest.call(this, 'POST', '/upload', {
		body: multipart.body,
		headers: { 'Content-Type': multipart.contentType },
		isUpload: true,
		itemIndex: i,
	});
	return toObjects(response);
}

// ── Image ────────────────────────────────────────────────────────────────────

export function buildImageRequest(
	model: string,
	prompt: string,
	aspectRatio: string,
	options: IDataObject,
	extraModelParams: IDataObject,
): IDataObject {
	const body: IDataObject = { model, prompt, aspectRatio };
	const imageUrls = splitList(options.imageUrls);
	if (imageUrls.length) body.imageUrls = imageUrls;

	const modelParams: IDataObject = {};
	if (typeof options.quality === 'string' && options.quality) modelParams.quality = options.quality;
	if (typeof options.style === 'string' && options.style.trim())
		modelParams.style = options.style.trim();
	if (typeof options.renderingSpeed === 'string' && options.renderingSpeed) {
		modelParams.rendering_speed = options.renderingSpeed;
	}
	if (typeof options.negativePrompt === 'string' && options.negativePrompt.trim()) {
		modelParams.negative_prompt = options.negativePrompt.trim();
	}
	if (typeof options.seed === 'number') modelParams.seed = options.seed;
	Object.assign(modelParams, extraModelParams);
	if (Object.keys(modelParams).length) body.modelParams = modelParams;

	if (typeof options.avatarId === 'string' && options.avatarId.trim()) {
		body.avatarId = options.avatarId.trim();
		const kinds = options.avatarReferenceKinds;
		if (Array.isArray(kinds) && kinds.length) body.avatarReferenceKinds = kinds;
	}
	if (typeof options.loraId === 'string' && options.loraId.trim()) {
		body.loraId = options.loraId.trim();
		if (typeof options.loraScale === 'number') body.loraScale = options.loraScale;
	}
	return body;
}

async function imageGenerate(this: Ctx, i: number): Promise<IDataObject[]> {
	const model = requireText.call(this, this.getNodeParameter('model', i) as string, 'Model', i);
	const prompt = requireText.call(
		this,
		this.getNodeParameter('prompt', i) as string,
		'Prompt',
		i,
		5,
		20000,
	);
	const aspectRatio = this.getNodeParameter('aspectRatio', i, '1:1') as string;
	const quantity = Math.min(
		Math.max(Math.round(this.getNodeParameter('quantity', i, 1) as number), 1),
		4,
	);
	const options = { ...(this.getNodeParameter('options', i, {}) as IDataObject) };
	if (options.avatarId !== undefined) options.avatarId = locatorValue(options.avatarId);
	const wait = this.getNodeParameter('waitForCompletion', i, true) as boolean;

	if (
		typeof options.avatarId === 'string' &&
		options.avatarId.trim() &&
		typeof options.loraId === 'string' &&
		options.loraId.trim()
	) {
		throw new NodeOperationError(
			this.getNode(),
			'Use either an avatar or an influencer, not both',
			{
				itemIndex: i,
			},
		);
	}

	const body = buildImageRequest(
		model,
		prompt,
		aspectRatio,
		options,
		parseJsonOption.call(this, options.modelParams, 'Model Parameters (JSON)', i),
	);

	// One request per image: each one is a separate, separately charged job
	// whose status can be followed on its own. Never retried automatically.
	const jobs: IDataObject[] = [];
	for (let n = 0; n < quantity; n++) {
		jobs.push(
			(await postzeeApiRequest.call(this, 'POST', '/generate-image', {
				body,
				itemIndex: i,
			})) as IDataObject,
		);
	}
	if (!wait) return jobs;

	const maxWaitMinutes = this.getNodeParameter('maxWaitMinutes', i, 10) as number;
	const results: IDataObject[] = [];
	for (const job of jobs) {
		results.push(await waitForJob.call(this, String(job.jobId), IMAGE_POLL, maxWaitMinutes, i));
	}
	return results;
}

// ── Video ────────────────────────────────────────────────────────────────────

export function buildVideoRequest(
	model: string,
	prompt: string,
	duration: number,
	aspectRatio: string,
	options: IDataObject,
): IDataObject {
	const body: IDataObject = { model, prompt, duration, aspectRatio };
	if (typeof options.resolution === 'string' && options.resolution)
		body.resolution = options.resolution;
	if (typeof options.generateAudio === 'boolean') body.generateAudio = options.generateAudio;
	if (typeof options.negativePrompt === 'string' && options.negativePrompt.trim()) {
		body.negativePrompt = options.negativePrompt.trim();
	}
	if (typeof options.imageUrl === 'string' && options.imageUrl.trim())
		body.imageUrl = options.imageUrl.trim();
	if (typeof options.endImageUrl === 'string' && options.endImageUrl.trim()) {
		body.endImageUrl = options.endImageUrl.trim();
	}
	if (typeof options.seed === 'number') body.seed = Math.max(0, Math.round(options.seed));
	return body;
}

export function buildAvatarVideoRequest(
	script: string,
	avatarId: string,
	avatarType: string,
	voiceId: string,
	options: IDataObject,
): IDataObject {
	const body: IDataObject = { script, avatarId, avatarType, voiceId };
	if (options.aspectRatio === '16:9' || options.aspectRatio === '9:16')
		body.aspectRatio = options.aspectRatio;
	if (typeof options.captions === 'boolean') body.captions = options.captions;
	if (typeof options.voiceSpeed === 'number') body.voiceSpeed = options.voiceSpeed;
	if (typeof options.voicePitch === 'number') body.voicePitch = options.voicePitch;
	if (typeof options.background === 'string' && options.background.trim()) {
		body.background = options.background.trim();
	}
	return body;
}

/**
 * Type of a HeyGen avatar ("avatar" or "talking_photo"), from the team's
 * HeyGen list. Falls back to "avatar" (the 3.0 default) when the list cannot
 * be read, so the lookup never blocks a generation that worked before.
 */
async function detectHeygenAvatarType(this: Ctx, avatarId: string, i: number): Promise<string> {
	let avatars: unknown;
	try {
		avatars = await postzeeApiRequest.call(this, 'GET', '/heygen-avatars', { itemIndex: i });
	} catch {
		return 'avatar';
	}
	const found = (Array.isArray(avatars) ? (avatars as IDataObject[]) : []).find(
		(avatar) => avatar.avatar_id === avatarId,
	);
	return found?.type === 'talking_photo' ? 'talking_photo' : 'avatar';
}

async function videoAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	let job: IDataObject;
	if (operation === 'generate') {
		const body = buildVideoRequest(
			requireText.call(this, this.getNodeParameter('model', i) as string, 'Model', i),
			requireText.call(this, this.getNodeParameter('prompt', i) as string, 'Prompt', i, 5, 10000),
			this.getNodeParameter('duration', i, 5) as number,
			this.getNodeParameter('aspectRatio', i, '16:9') as string,
			this.getNodeParameter('options', i, {}) as IDataObject,
		);
		if (body.endImageUrl && !body.imageUrl) {
			throw new NodeOperationError(this.getNode(), 'An end image needs a start image too', {
				itemIndex: i,
			});
		}
		job = (await postzeeApiRequest.call(this, 'POST', '/generate-video-ai', {
			body,
			itemIndex: i,
		})) as IDataObject;
	} else if (operation === 'generateAvatarVideo') {
		const script = requireText.call(
			this,
			this.getNodeParameter('script', i) as string,
			'Script',
			i,
			20,
			1500,
		);
		const avatarId = readLocator.call(this, 'avatarId', 'Avatar', i);
		let avatarType = this.getNodeParameter('avatarType', i, 'auto') as string;
		if (avatarType !== 'avatar' && avatarType !== 'talking_photo') {
			avatarType = await detectHeygenAvatarType.call(this, avatarId, i);
		}
		const body = buildAvatarVideoRequest(
			script,
			avatarId,
			avatarType,
			readLocator.call(this, 'voiceId', 'Voice', i),
			this.getNodeParameter('avatarVideoOptions', i, {}) as IDataObject,
		);
		job = (await postzeeApiRequest.call(this, 'POST', '/generate-heygen-video', {
			body,
			itemIndex: i,
		})) as IDataObject;
	} else {
		throw new NodeOperationError(this.getNode(), `Unknown video operation "${operation}"`, {
			itemIndex: i,
		});
	}

	if (!(this.getNodeParameter('waitForCompletion', i, true) as boolean)) return [job];
	const maxWaitMinutes = this.getNodeParameter('maxWaitMinutes', i, 20) as number;
	return [await waitForJob.call(this, String(job.jobId), VIDEO_POLL, maxWaitMinutes, i)];
}

// ── Job ──────────────────────────────────────────────────────────────────────

async function jobAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	const jobId = requireText.call(this, this.getNodeParameter('jobId', i) as string, 'Job ID', i);
	if (operation === 'get') {
		const status = (await postzeeApiRequest.call(
			this,
			'GET',
			`/jobs/${pathSegment(jobId)}/status`,
			{
				itemIndex: i,
			},
		)) as IDataObject;
		return [withMediaShortcuts(status)];
	}
	if (operation === 'wait') {
		const maxWaitMinutes = this.getNodeParameter('maxWaitMinutes', i, 20) as number;
		return [
			await waitForJob.call(
				this,
				jobId,
				{ ...IMAGE_POLL, maxIntervalSeconds: 90 },
				maxWaitMinutes,
				i,
			),
		];
	}
	throw new NodeOperationError(this.getNode(), `Unknown job operation "${operation}"`, {
		itemIndex: i,
	});
}

// ── Avatar ───────────────────────────────────────────────────────────────────

export function buildAvatarCreateBody(
	name: string,
	renderStyle: string,
	illustrationDimension: string | undefined,
	look: IDataObject,
): IDataObject {
	const body: IDataObject = { name, renderStyle };
	if (renderStyle === 'illustration' && illustrationDimension)
		body.illustrationDimension = illustrationDimension;
	for (const [key, value] of Object.entries(look)) {
		if (value === undefined || value === null || value === '') continue;
		if (key === 'referenceUrls') {
			const urls = splitList(value);
			if (urls.length) body.referenceUrls = urls.slice(0, 8);
			continue;
		}
		if (Array.isArray(value) && !value.length) continue;
		if (typeof value === 'string') {
			body[key] = value.trim();
			continue;
		}
		body[key] = value;
	}
	if (!body.referenceUrls) delete body.referenceMode;
	return body;
}

async function avatarAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation === 'create') {
		const body = buildAvatarCreateBody(
			requireText.call(this, this.getNodeParameter('name', i) as string, 'Name', i, 1, 80),
			this.getNodeParameter('renderStyle', i) as string,
			this.getNodeParameter('illustrationDimension', i, undefined) as string | undefined,
			this.getNodeParameter('look', i, {}) as IDataObject,
		);
		const avatar = (await postzeeApiRequest.call(this, 'POST', '/avatars', {
			body,
			itemIndex: i,
		})) as IDataObject;
		if (!(this.getNodeParameter('waitForCompletion', i, true) as boolean) || !avatar?.id)
			return [avatar];
		const maxWaitMinutes = this.getNodeParameter('maxWaitMinutes', i, 10) as number;
		const result = await pollUntilFinished(
			{ ...AVATAR_POLL, maxWaitSeconds: Math.max(1, maxWaitMinutes) * 60 },
			{
				fetchStatus: async () =>
					(await postzeeApiRequest.call(this, 'GET', `/avatars/${pathSegment(String(avatar.id))}`, {
						itemIndex: i,
					})) as IDataObject,
				isFinished: isAvatarFinished,
				isCancelled: () => isCancelled.call(this),
			},
		);
		if (!result.finished) return [{ ...avatar, ...result.status, waitTimedOut: true }];
		return [result.status];
	}

	if (operation === 'estimate') {
		const renderStyle = this.getNodeParameter('renderStyle', i) as string;
		const options = this.getNodeParameter('estimateOptions', i, {}) as IDataObject;
		const body: IDataObject = { renderStyle };
		if (renderStyle === 'illustration') {
			body.illustrationDimension = this.getNodeParameter(
				'illustrationDimension',
				i,
				'd2',
			) as string;
		}
		if (options.aspectRatio) body.aspectRatio = options.aspectRatio;
		if (typeof options.model === 'string' && options.model.trim())
			body.model = options.model.trim();
		return toObjects(
			await postzeeApiRequest.call(this, 'POST', '/avatars/estimate', { body, itemIndex: i }),
		);
	}

	if (operation === 'getAll') {
		const scope = this.getNodeParameter('scope', i, 'mine') as string;
		const filters = this.getNodeParameter('filters', i, {}) as IDataObject;
		const returnAll = this.getNodeParameter('returnAll', i, false) as boolean;
		const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i, 50) as number);
		const results: IDataObject[] = [];
		let cursor: string | undefined;
		do {
			const qs: IDataObject = { scope, ...filters };
			if (cursor) qs.cursor = cursor;
			const page = (await postzeeApiRequest.call(this, 'GET', '/avatars', {
				qs,
				itemIndex: i,
			})) as IDataObject;
			const pageItems = Array.isArray(page?.items) ? (page.items as IDataObject[]) : [];
			results.push(...pageItems);
			cursor =
				typeof page?.nextCursor === 'string' && page.nextCursor ? page.nextCursor : undefined;
			if (!pageItems.length) break;
		} while (cursor && results.length < limit);
		const list = Number.isFinite(limit) ? results.slice(0, limit) : results;
		return wantsSimplify.call(this, i) ? list.map(simplifyAvatar) : list;
	}

	const avatarId = pathSegment(readLocator.call(this, 'avatarId', 'Avatar', i));
	if (operation === 'get') {
		const avatar = toObjects(
			await postzeeApiRequest.call(this, 'GET', `/avatars/${avatarId}`, { itemIndex: i }),
		);
		return wantsSimplify.call(this, i) ? avatar.map(simplifyAvatar) : avatar;
	}
	if (operation === 'rename') {
		const name = requireText.call(
			this,
			this.getNodeParameter('name', i) as string,
			'Name',
			i,
			1,
			80,
		);
		await postzeeApiRequest.call(this, 'PATCH', `/avatars/${avatarId}`, {
			body: { name },
			itemIndex: i,
		});
		return [{ success: true, id: decodeURIComponent(avatarId), name }];
	}
	if (operation === 'delete') {
		await postzeeApiRequest.call(this, 'DELETE', `/avatars/${avatarId}`, { itemIndex: i });
		return [{ success: true, deleted: true, id: decodeURIComponent(avatarId) }];
	}
	throw new NodeOperationError(this.getNode(), `Unknown avatar operation "${operation}"`, {
		itemIndex: i,
	});
}

// ── Account / Prompt ─────────────────────────────────────────────────────────

async function accountAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation !== 'getCredits') {
		throw new NodeOperationError(this.getNode(), `Unknown account operation "${operation}"`, {
			itemIndex: i,
		});
	}
	return toObjects(await postzeeApiRequest.call(this, 'GET', '/credits', { itemIndex: i }));
}

async function promptAction(this: Ctx, operation: string, i: number): Promise<IDataObject[]> {
	if (operation !== 'enhance') {
		throw new NodeOperationError(this.getNode(), `Unknown prompt operation "${operation}"`, {
			itemIndex: i,
		});
	}
	const options = this.getNodeParameter('options', i, {}) as IDataObject;
	const body: IDataObject = {
		prompt: requireText.call(
			this,
			this.getNodeParameter('prompt', i) as string,
			'Prompt',
			i,
			1,
			2000,
		),
		mediaType: this.getNodeParameter('mediaType', i, 'image') as string,
	};
	if (typeof options.model === 'string' && options.model.trim()) body.model = options.model.trim();
	if (typeof options.stylePreferences === 'string' && options.stylePreferences.trim()) {
		body.stylePreferences = options.stylePreferences.trim().slice(0, 500);
	}
	const result = toObjects(
		await postzeeApiRequest.call(this, 'POST', '/enhance-prompt', { body, itemIndex: i }),
	);
	const answer = result[0] ?? {};
	if (answer.success === false || typeof answer.enhancedPrompt !== 'string') {
		// The API answers 200 with success: false (and the original prompt) when
		// no AI provider could enhance it. Report it instead of passing the
		// unchanged prompt on as if it had been enhanced.
		const reason = typeof answer.error === 'string' && answer.error ? answer.error : undefined;
		throw new NodeApiError(
			this.getNode(),
			{ success: false, error: reason ?? null } as JsonObject,
			{
				message: 'Postzee could not enhance the prompt',
				description: `${reason ? `${reason}. ` : ''}No credits were used. Try again in a moment, or use the original prompt.`,
				itemIndex: i,
			},
		);
	}
	return result;
}

export async function executeOperation(
	this: Ctx,
	resource: string,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	switch (resource) {
		case 'post':
			return await postAction.call(this, operation, i);
		case 'channel':
			return await channelAction.call(this, operation, i);
		case 'customer':
			return await customerAction.call(this, operation, i);
		case 'media':
			if (operation === 'upload') return await mediaUpload.call(this, i);
			break;
		case 'image':
			if (operation === 'generate') return await imageGenerate.call(this, i);
			break;
		case 'video':
			return await videoAction.call(this, operation, i);
		case 'job':
			return await jobAction.call(this, operation, i);
		case 'avatar':
			return await avatarAction.call(this, operation, i);
		case 'account':
			return await accountAction.call(this, operation, i);
		case 'prompt':
			return await promptAction.call(this, operation, i);
		default:
			break;
	}
	throw new NodeOperationError(
		this.getNode(),
		`Unknown operation "${operation}" for "${resource}"`,
		{
			itemIndex: i,
		},
	);
}
