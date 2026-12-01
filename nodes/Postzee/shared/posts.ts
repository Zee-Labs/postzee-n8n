import type { IDataObject } from 'n8n-workflow';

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
	now?: Date;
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

/** Builds the POST /posts body (modern `posts[].channel.id` shape). */
export function buildCreatePostBody(input: CreatePostInput): IDataObject {
	const date =
		input.type === 'schedule' && input.date ? input.date : (input.now ?? new Date()).toISOString();

	const post: IDataObject = {
		channel: { id: input.channelId },
		value: input.entries.map((entry) => ({
			content: entry.content,
			image: entry.media.map((media) => ({ id: media.id, path: media.path })),
		})),
		settings: input.settings,
	};
	if (input.group) post.group = input.group;

	return {
		type: input.type,
		shortLink: input.shortLink,
		date,
		tags: labelled(input.tags),
		posts: [post],
	};
}
