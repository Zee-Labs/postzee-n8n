import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

/** Reads one node parameter (the node passes getNodeParameter, tests pass a map). */
export type ParamGetter = (name: string, fallback: unknown) => unknown;

export interface PlatformInfo {
	value: string;
	name: string;
}

/**
 * Platforms that can be connected in Postzee today. Values are the platform
 * identifiers the API returns in `channel.platform`. Threads and Google
 * Business Profile are not listed: they cannot be connected yet.
 */
export const PLATFORMS: readonly PlatformInfo[] = [
	{ name: 'Bluesky', value: 'bluesky' },
	{ name: 'Dev.to', value: 'devto' },
	{ name: 'Discord', value: 'discord' },
	{ name: 'Dribbble', value: 'dribbble' },
	{ name: 'Facebook Page', value: 'facebook' },
	{ name: 'Farcaster (Warpcast)', value: 'wrapcast' },
	{ name: 'Hashnode', value: 'hashnode' },
	{ name: 'Instagram (Facebook Business)', value: 'instagram' },
	{ name: 'Instagram (Standalone)', value: 'instagram-standalone' },
	{ name: 'Lemmy', value: 'lemmy' },
	{ name: 'LinkedIn', value: 'linkedin' },
	{ name: 'LinkedIn Page', value: 'linkedin-page' },
	{ name: 'Listmonk', value: 'listmonk' },
	{ name: 'Mastodon', value: 'mastodon' },
	{ name: 'Medium', value: 'medium' },
	{ name: 'Nostr', value: 'nostr' },
	{ name: 'Pinterest', value: 'pinterest' },
	{ name: 'Reddit', value: 'reddit' },
	{ name: 'Slack', value: 'slack' },
	{ name: 'Telegram', value: 'telegram' },
	{ name: 'TikTok', value: 'tiktok' },
	{ name: 'VK', value: 'vk' },
	{ name: 'WordPress', value: 'wordpress' },
	{ name: 'X (Twitter)', value: 'x' },
	{ name: 'YouTube', value: 'youtube' },
];

/** Splits "a, b,c" into trimmed, non-empty values. */
export function splitList(value: unknown): string[] {
	if (Array.isArray(value)) return value.map((entry) => String(entry).trim()).filter(Boolean);
	if (typeof value !== 'string') return [];
	return value
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);
}

function str(get: ParamGetter, name: string): string {
	const value = get(name, '');
	return value === undefined || value === null ? '' : String(value).trim();
}

function bool(get: ParamGetter, name: string, fallback: boolean): boolean {
	return get(name, fallback) === true;
}

function labelled(values: string[]): IDataObject[] {
	return values.map((value) => ({ value, label: value }));
}

/**
 * Builds `posts[].settings` for a platform from the node parameters. Only the
 * fields the Postzee API validates for that platform are sent.
 */
export function buildPlatformSettings(platform: string, get: ParamGetter): IDataObject {
	const settings: IDataObject = { __type: platform };

	switch (platform) {
		case 'instagram':
		case 'instagram-standalone': {
			const postType = str(get, 'instagramPostType');
			settings.post_type = postType === 'story' ? 'story' : 'post';
			settings.collaborators = splitList(get('instagramCollaborators', '')).map((name) => ({
				label: name.replace(/^@/, ''),
			}));
			if (bool(get, 'instagramTrialReel', false)) {
				settings.trial_reel = true;
				settings.trial_graduation = str(get, 'instagramTrialGraduation') || 'SS_PERFORMANCE';
				settings.trial_fallback = str(get, 'instagramTrialFallback') || 'fail';
			}
			break;
		}
		case 'linkedin':
		case 'linkedin-page':
			if (bool(get, 'linkedinCarousel', false)) settings.post_as_images_carousel = true;
			break;
		case 'facebook': {
			const link = str(get, 'facebookUrl');
			if (link) settings.url = link;
			break;
		}
		case 'x': {
			const community = str(get, 'xCommunity');
			if (community) settings.community = community;
			break;
		}
		case 'youtube':
			settings.title = str(get, 'youtubeTitle');
			settings.type = str(get, 'youtubePrivacy') || 'public';
			settings.tags = labelled(splitList(get('youtubeTags', '')));
			settings.madeForKids = bool(get, 'youtubeMadeForKids', false);
			settings.containsSyntheticMedia = bool(get, 'youtubeSyntheticMedia', false);
			settings.paidProductPlacement = bool(get, 'youtubePaidPlacement', false);
			break;
		case 'tiktok': {
			const title = str(get, 'tiktokTitle');
			if (title) settings.title = title;
			settings.privacy_level = str(get, 'tiktokPrivacy');
			settings.duet = bool(get, 'tiktokDuet', false);
			settings.stitch = bool(get, 'tiktokStitch', false);
			settings.comment = bool(get, 'tiktokComment', false);
			settings.autoAddMusic = bool(get, 'tiktokAutoAddMusic', false) ? 'yes' : 'no';
			settings.brand_content_toggle = bool(get, 'tiktokBrandedContent', false);
			settings.brand_organic_toggle = bool(get, 'tiktokOwnBrand', false);
			settings.video_made_with_ai = bool(get, 'tiktokAiGenerated', false);
			settings.content_posting_method = str(get, 'tiktokPostingMethod') || 'DIRECT_POST';
			break;
		}
		case 'medium': {
			settings.title = str(get, 'mediumTitle');
			settings.subtitle = str(get, 'mediumSubtitle');
			settings.tags = labelled(splitList(get('mediumTags', '')).slice(0, 4));
			const canonical = str(get, 'mediumCanonicalUrl');
			if (canonical) settings.canonical = canonical;
			const publication = str(get, 'mediumPublication');
			if (publication) settings.publication = publication;
			break;
		}
		case 'pinterest': {
			settings.board = str(get, 'pinterestBoard');
			const title = str(get, 'pinterestTitle');
			if (title) settings.title = title;
			const link = str(get, 'pinterestLink');
			if (link) settings.link = link;
			break;
		}
		case 'reddit': {
			const type = str(get, 'redditType') || 'self';
			const value: IDataObject = {
				subreddit: str(get, 'redditSubreddit').replace(/^\/?r\//i, ''),
				title: str(get, 'redditTitle'),
				type,
				url: type === 'link' ? str(get, 'redditUrl') : '',
				is_flair_required: false,
			};
			const flairId = str(get, 'redditFlairId');
			if (flairId) {
				value.is_flair_required = true;
				value.flair = { id: flairId, name: str(get, 'redditFlairName') || flairId };
			}
			settings.subreddit = [{ value }];
			break;
		}
		case 'lemmy': {
			const value: IDataObject = {
				subreddit: str(get, 'lemmyCommunity'),
				id: str(get, 'lemmyCommunityId'),
				title: str(get, 'lemmyTitle'),
			};
			const url = str(get, 'lemmyUrl');
			if (url) value.url = url;
			settings.subreddit = [{ value }];
			break;
		}
		case 'dribbble': {
			settings.title = str(get, 'dribbbleTitle');
			const team = str(get, 'dribbbleTeam');
			if (team) settings.team = team;
			break;
		}
		case 'discord':
			settings.channel = str(get, 'discordChannelId');
			break;
		case 'slack':
			settings.channel = str(get, 'slackChannelId');
			break;
		case 'devto': {
			settings.title = str(get, 'devtoTitle');
			settings.tags = splitList(get('devtoTags', ''))
				.slice(0, 4)
				.map((label, index) => ({ value: index + 1, label }));
			const canonical = str(get, 'devtoCanonicalUrl');
			if (canonical) settings.canonical = canonical;
			const organization = str(get, 'devtoOrganization');
			if (organization) settings.organization = organization;
			break;
		}
		case 'hashnode': {
			settings.title = str(get, 'hashnodeTitle');
			const subtitle = str(get, 'hashnodeSubtitle');
			if (subtitle) settings.subtitle = subtitle;
			settings.publication = str(get, 'hashnodePublicationId');
			settings.tags = labelled(splitList(get('hashnodeTagIds', '')));
			const canonical = str(get, 'hashnodeCanonicalUrl');
			if (canonical) settings.canonical = canonical;
			break;
		}
		case 'wordpress':
			settings.title = str(get, 'wordpressTitle');
			settings.type = str(get, 'wordpressType') || 'posts';
			break;
		case 'listmonk': {
			settings.subject = str(get, 'listmonkSubject');
			settings.preview = str(get, 'listmonkPreview');
			settings.list = str(get, 'listmonkListId');
			const template = str(get, 'listmonkTemplateId');
			if (template) settings.template = template;
			break;
		}
		default:
			break;
	}

	return settings;
}

export interface MediaReference {
	id: string;
	path: string;
}

export interface ContentEntry {
	content: string;
	media: MediaReference[];
}

/**
 * File endings POST /posts accepts for a media URL: any letter case, and a
 * query string or fragment after the extension is ignored (same rule as the
 * API's ValidUrlExtension).
 */
export const POST_MEDIA_EXTENSIONS: readonly string[] = [
	'png',
	'jpg',
	'jpeg',
	'gif',
	'webp',
	'mp4',
	'mov',
	'webm',
];

/** Whether a media URL can be attached to a post. */
export function isPostableMediaPath(path: string): boolean {
	const fileName = path.trim().split(/[?#]/)[0].split('/').pop() ?? '';
	const dot = fileName.lastIndexOf('.');
	if (dot <= 0 || dot === fileName.length - 1) return false;
	return POST_MEDIA_EXTENSIONS.includes(fileName.slice(dot + 1).toLowerCase());
}

/** Normalises the media list typed in the node (empty rows are skipped). */
export function toMediaList(rows: unknown): MediaReference[] {
	if (!Array.isArray(rows)) return [];
	return rows
		.map((row) => row as IDataObject)
		.filter((row) => row && (row.id || row.path))
		.map((row) => ({ id: String(row.id ?? '').trim(), path: String(row.path ?? '').trim() }));
}

export interface CreatePostInput {
	type: 'now' | 'schedule' | 'draft';
	date?: string;
	channelId: string;
	settings: IDataObject;
	entries: ContentEntry[];
	shortLink: boolean;
	tags: string[];
	group?: string;
}

const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;

function zoneOffsetMinutes(utcMs: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	}).formatToParts(new Date(utcMs));
	const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
	const asUtc = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second'),
	);
	return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/**
 * Turns the date picked in n8n into an ISO UTC string. A date without a time
 * zone is read in the workflow's time zone (what the n8n date picker shows).
 * Throws on an unreadable date.
 */
export function toUtcIso(value: string, timeZone: string): string {
	const text = String(value).trim();
	if (HAS_ZONE.test(text)) {
		const parsed = Date.parse(text);
		if (Number.isNaN(parsed)) throw new Error(`Invalid date: ${text}`);
		return new Date(parsed).toISOString();
	}
	const match =
		/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(text);
	if (!match) throw new Error(`Invalid date: ${text}`);
	const [, y, mo, d, h = '0', mi = '0', se = '0', ms = '0'] = match;
	const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se, +ms.padEnd(3, '0'));
	let utc = wall - zoneOffsetMinutes(wall, timeZone) * 60000;
	// Second pass settles dates next to a daylight saving change.
	utc = wall - zoneOffsetMinutes(utc, timeZone) * 60000;
	return new Date(utc).toISOString();
}

/** Error raised by normaliseScheduleDate; the message is shown to the user. */
export class ScheduleDateError extends Error {}

export interface ScheduleDateOptions {
	/**
	 * Whether the value was typed or picked in the parameter (not computed by an
	 * expression). Only such values may lose an offset (see below).
	 */
	fixedValue?: boolean;
	/** The workflow time zone (IANA), used to recognise the picker's own offset. */
	workflowTimeZone?: string;
}

const SCHEDULE_DATE =
	/^(\d{4}-\d{2}-\d{2})[Tt ](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?)(?:\s*(Z|[+-]\d{2}(?::?\d{2})?))?$/i;

/** "+05:30", "-0300", "+05", "Z" -> minutes east of UTC. */
function offsetToMinutes(offset: string): number {
	if (/^z$/i.test(offset)) return 0;
	const sign = offset.startsWith('-') ? -1 : 1;
	const digits = offset.slice(1).replace(':', '');
	return sign * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4) || '0'));
}

function isLuxonDateTime(value: unknown): value is { toISO: () => string | null } {
	return (
		value !== null &&
		typeof value === 'object' &&
		typeof (value as { toISO?: unknown }).toISO === 'function'
	);
}

/**
 * Turns the Date parameter of Post > Create into the value sent to Postzee.
 *
 * Postzee reads a date without an offset in the team's time zone (Settings >
 * Preferences), so the node sends the wall clock the user chose and never
 * converts it:
 *
 * - `2027-01-15T09:00`, `2027-01-15 09:00:30` -> sent as is (a space becomes
 *   `T`): the team's local time.
 * - A numeric offset (`-03:00`, `+0530`, `+05`) -> sent unchanged: an exact
 *   instant.
 * - A trailing `Z` (for example `{{ $now.toISO() }}` in a UTC workflow, or
 *   `toISOString()`) -> `Z` becomes `+00:00`, because Postzee reads `Z` as the
 *   team's local time but `+00:00` as exact UTC. The instant stays the one the
 *   expression computed.
 * - A Luxon DateTime or a JS Date returned by an expression is an instant: it
 *   is sent as ISO with its offset (`+00:00` instead of `Z`).
 * - The n8n date picker stores the digits the user clicked, without an offset
 *   (`YYYY-MM-DDTHH:mm:ss` in n8n 1.x and 2.x). Those digits are exactly the
 *   team wall clock the user means, so they are sent untouched. Should a picked
 *   (non-expression) value ever carry the workflow time zone's own offset (as
 *   some n8n versions or imported workflows do), that offset is the picker
 *   reading the digits in the workflow zone, not a choice of the user: it is
 *   dropped so the digits stay the team wall clock. Any other offset is kept.
 *
 * Throws ScheduleDateError for an empty value, a date without a time or an
 * unreadable value.
 */
export function normaliseScheduleDate(value: unknown, options: ScheduleDateOptions = {}): string {
	let text: string;
	let fixedValue = options.fixedValue === true;
	if (value instanceof Date) {
		if (Number.isNaN(value.getTime())) throw new ScheduleDateError('The date is not valid');
		text = value.toISOString().replace(/\.000Z$/, 'Z');
		fixedValue = false;
	} else if (isLuxonDateTime(value)) {
		const iso = value.toISO();
		if (!iso) throw new ScheduleDateError('The date is not valid');
		text = iso.replace(/\.000(?=Z|[+-])/, '');
		fixedValue = false;
	} else if (typeof value === 'string') {
		// A DateTime mixed with text in an expression reads "[DateTime: 2027-...]".
		text = value.trim().replace(/^\[DateTime: (.*)\]$/, '$1');
	} else if (value === undefined || value === null) {
		text = '';
	} else {
		throw new ScheduleDateError('The date is not valid');
	}

	if (!text) throw new ScheduleDateError('A date and time are required');
	const match = SCHEDULE_DATE.exec(text);
	if (!match) {
		if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
			throw new ScheduleDateError(`"${text}" has no time. Add one, for example ${text}T09:00`);
		}
		throw new ScheduleDateError(`"${text}" is not a valid date`);
	}
	const [, day, time, offset] = match;
	const wallClock = `${day}T${time}`;
	if (!offset) return wallClock;

	if (fixedValue && options.workflowTimeZone) {
		// The offset is the workflow zone's own when that zone has this offset at
		// the instant it denotes (exact around daylight saving changes too).
		const [y, mo, d] = day.split('-').map(Number);
		const [h, mi] = time.split(':').map(Number);
		const given = offsetToMinutes(offset);
		const instant = Date.UTC(y, mo - 1, d, h, mi) - given * 60000;
		let isWorkflowOffset = false;
		try {
			isWorkflowOffset = zoneOffsetMinutes(instant, options.workflowTimeZone) === given;
		} catch {
			// Unknown workflow zone: keep the offset.
		}
		if (isWorkflowOffset) return wallClock;
	}

	if (/^z$/i.test(offset)) return `${wallClock}+00:00`;
	return text;
}

/**
 * Reads the Date of Post > Create as the team wall clock (or an exact instant
 * when it carries an offset). See normaliseScheduleDate.
 */
export function readScheduleDate(this: IExecuteFunctions, name: string, i: number): string {
	const raw = this.getNodeParameter(name, i, '') as unknown;
	const stored = this.getNode().parameters?.[name];
	try {
		return normaliseScheduleDate(raw, {
			fixedValue: !(typeof stored === 'string' && stored.startsWith('=')),
			workflowTimeZone: this.getTimezone(),
		});
	} catch (error) {
		// normaliseScheduleDate only throws ScheduleDateError (a message for the user).
		throw new NodeOperationError(this.getNode(), (error as Error).message, {
			itemIndex: i,
			description:
				"Use your Postzee team's time zone (Settings → Preferences), e.g. 2027-01-15T09:00. Add an offset like -03:00 for an exact instant; +00:00 means UTC.",
		});
	}
}

/** Builds the POST /posts body (modern `posts[].channel.id` shape). */
export function buildCreatePostBody(input: CreatePostInput): IDataObject {
	const post: IDataObject = {
		channel: { id: input.channelId },
		value: input.entries.map((entry) => ({
			content: entry.content,
			image: entry.media.map((media) => ({ id: media.id, path: media.path })),
		})),
		settings: input.settings,
	};
	if (input.group) post.group = input.group;

	const body: IDataObject = {
		type: input.type,
		shortLink: input.shortLink,
	};
	// Only a scheduled post carries a date: "now" publishes at once and a draft
	// has no publication time.
	if (input.type === 'schedule' && input.date) body.date = input.date;
	body.tags = labelled(input.tags);
	body.posts = [post];
	return body;
}
