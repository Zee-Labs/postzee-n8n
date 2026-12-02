import { describe, expect, it } from 'vitest';
import { assert } from './helpers';

import {
	PLATFORMS,
	buildCreatePostBody,
	buildPlatformSettings,
	normaliseScheduleDate,
	splitList,
	toMediaList,
	toUtcIso,
} from '../nodes/Postzee/shared/posts';
import {
	buildMultipartBody,
	resolveUploadType,
	safeFileName,
} from '../nodes/Postzee/shared/upload';
import {
	buildAvatarCreateBody,
	buildAvatarVideoRequest,
	buildImageRequest,
	buildVideoRequest,
} from '../nodes/Postzee/v2/actions';

const getter = (values: Record<string, unknown>) => (name: string, fallback: unknown) =>
	name in values ? values[name] : fallback;

describe('platform settings', () => {
	it('lists the connectable platforms with API identifiers', () => {
		const values = PLATFORMS.map((platform) => platform.value);
		assert.ok(values.includes('wrapcast'), 'Farcaster uses the "wrapcast" identifier');
		assert.ok(!values.includes('farcaster'));
		assert.ok(
			!values.includes('threads') && !values.includes('gmb'),
			'coming soon platforms are hidden',
		);
		assert.equal(new Set(values).size, values.length);
	});

	it('builds Instagram settings with collaborators and trial reels', () => {
		const settings = buildPlatformSettings(
			'instagram',
			getter({
				instagramPostType: 'post',
				instagramCollaborators: '@alice, bob',
				instagramTrialReel: true,
				instagramTrialGraduation: 'MANUAL',
				instagramTrialFallback: 'publish_normal',
			}),
		);
		assert.deepEqual(settings, {
			__type: 'instagram',
			post_type: 'post',
			collaborators: [{ label: 'alice' }, { label: 'bob' }],
			trial_reel: true,
			trial_graduation: 'MANUAL',
			trial_fallback: 'publish_normal',
		});
	});

	it('builds TikTok settings with every disclosure the API validates', () => {
		const settings = buildPlatformSettings(
			'tiktok',
			getter({ tiktokPrivacy: 'SELF_ONLY', tiktokComment: true, tiktokAiGenerated: true }),
		);
		assert.deepEqual(settings, {
			__type: 'tiktok',
			privacy_level: 'SELF_ONLY',
			duet: false,
			stitch: false,
			comment: true,
			autoAddMusic: 'no',
			brand_content_toggle: false,
			brand_organic_toggle: false,
			video_made_with_ai: true,
			content_posting_method: 'DIRECT_POST',
		});
	});

	it('builds the nested Reddit and Lemmy shapes', () => {
		const reddit = buildPlatformSettings(
			'reddit',
			getter({
				redditSubreddit: 'r/n8n',
				redditTitle: 'Hello',
				redditType: 'link',
				redditUrl: 'https://n8n.io',
			}),
		);
		assert.deepEqual(reddit.subreddit, [
			{
				value: {
					subreddit: 'n8n',
					title: 'Hello',
					type: 'link',
					url: 'https://n8n.io',
					is_flair_required: false,
				},
			},
		]);
		const lemmy = buildPlatformSettings(
			'lemmy',
			getter({ lemmyCommunity: 'tech', lemmyCommunityId: '12', lemmyTitle: 'Hi' }),
		);
		assert.deepEqual(lemmy.subreddit, [{ value: { subreddit: 'tech', id: '12', title: 'Hi' } }]);
	});

	it('sends the required fields of Discord, Slack, YouTube and WordPress', () => {
		assert.equal(
			buildPlatformSettings('discord', getter({ discordChannelId: '99' })).channel,
			'99',
		);
		assert.equal(buildPlatformSettings('slack', getter({ slackChannelId: 'C1' })).channel, 'C1');
		const youtube = buildPlatformSettings(
			'youtube',
			getter({ youtubeTitle: 'T', youtubeTags: 'a, b' }),
		);
		assert.equal(youtube.type, 'public');
		assert.deepEqual(youtube.tags, [
			{ value: 'a', label: 'a' },
			{ value: 'b', label: 'b' },
		]);
		assert.equal(buildPlatformSettings('wordpress', getter({ wordpressTitle: 'x' })).type, 'posts');
	});

	it('limits Medium and Dev.to tags to 4', () => {
		const medium = buildPlatformSettings('medium', getter({ mediumTags: 'a,b,c,d,e' }));
		assert.equal((medium.tags as unknown[]).length, 4);
		const devto = buildPlatformSettings('devto', getter({ devtoTags: 'a,b,c,d,e' }));
		assert.deepEqual((devto.tags as unknown[])[0], { value: 1, label: 'a' });
	});

	it('only sends __type for platforms without settings', () => {
		assert.deepEqual(buildPlatformSettings('bluesky', getter({})), { __type: 'bluesky' });
	});
});

describe('create post body', () => {
	it('uses the modern channel shape and sends no date for "now"', () => {
		const body = buildCreatePostBody({
			type: 'now',
			channelId: 'ch1',
			settings: { __type: 'x' },
			entries: [
				{ content: 'Hello', media: [{ id: 'm1', path: 'https://cdn.postzee.app/a.png' }] },
				{ content: 'Second', media: [] },
			],
			shortLink: false,
			tags: ['Launch'],
		});
		assert.deepEqual(body, {
			type: 'now',
			shortLink: false,
			tags: [{ value: 'Launch', label: 'Launch' }],
			posts: [
				{
					channel: { id: 'ch1' },
					value: [
						{ content: 'Hello', image: [{ id: 'm1', path: 'https://cdn.postzee.app/a.png' }] },
						{ content: 'Second', image: [] },
					],
					settings: { __type: 'x' },
				},
			],
		});
	});

	it('keeps the scheduled date and the group', () => {
		const body = buildCreatePostBody({
			type: 'schedule',
			date: '2026-12-24T09:00:00.000Z',
			channelId: 'ch1',
			settings: { __type: 'x' },
			entries: [{ content: 'Hi', media: [] }],
			shortLink: true,
			tags: [],
			group: 'g1',
		});
		assert.equal(body.date, '2026-12-24T09:00:00.000Z');
		assert.equal((body.posts as Array<Record<string, unknown>>)[0].group, 'g1');
	});
});

describe('toUtcIso', () => {
	it('keeps dates that carry a zone', () => {
		assert.equal(toUtcIso('2026-12-01T10:00:00Z', 'America/Sao_Paulo'), '2026-12-01T10:00:00.000Z');
		assert.equal(toUtcIso('2026-12-01T10:00:00-03:00', 'UTC'), '2026-12-01T13:00:00.000Z');
	});

	it('reads dates without a zone in the workflow time zone', () => {
		assert.equal(toUtcIso('2026-12-01T10:00:00', 'America/Sao_Paulo'), '2026-12-01T13:00:00.000Z');
		assert.equal(toUtcIso('2026-07-01T10:00:00', 'Europe/Berlin'), '2026-07-01T08:00:00.000Z');
		assert.equal(toUtcIso('2026-01-15T10:00:00', 'Europe/Berlin'), '2026-01-15T09:00:00.000Z');
		assert.equal(toUtcIso('2026-12-01', 'UTC'), '2026-12-01T00:00:00.000Z');
	});

	it('rejects unreadable dates', () => {
		assert.throws(() => toUtcIso('tomorrow', 'UTC'));
	});
});

describe('lists', () => {
	it('splits comma lists and media rows', () => {
		assert.deepEqual(splitList(' a, ,b '), ['a', 'b']);
		assert.deepEqual(splitList(undefined), []);
		assert.deepEqual(toMediaList([{ id: ' 1 ', path: 'u' }, {}, null]), [{ id: '1', path: 'u' }]);
	});
});

describe('uploads', () => {
	it('accepts only the formats Postzee stores', () => {
		assert.deepEqual(resolveUploadType('image/jpeg', 'a.jpg'), {
			mime: 'image/jpeg',
			kind: 'image',
		});
		assert.deepEqual(resolveUploadType('image/jpg', 'a.jpg'), {
			mime: 'image/jpeg',
			kind: 'image',
		});
		assert.deepEqual(resolveUploadType('video/quicktime', 'a.mov'), {
			mime: 'video/quicktime',
			kind: 'video',
		});
		assert.deepEqual(resolveUploadType('application/octet-stream', 'clip.WEBM'), {
			mime: 'video/webm',
			kind: 'video',
		});
		assert.equal(resolveUploadType('application/pdf', 'a.pdf'), undefined);
		assert.equal(resolveUploadType('image/svg+xml', 'a.svg'), undefined);
		assert.equal(resolveUploadType('application/octet-stream', 'a.exe'), undefined);
	});

	it('builds a valid multipart body', () => {
		const { body, contentType } = buildMultipartBody(
			Buffer.from('DATA'),
			'photo.png',
			'image/png',
			'XYZ',
		);
		assert.equal(contentType, 'multipart/form-data; boundary=XYZ');
		assert.equal(
			body.toString('utf8'),
			'--XYZ\r\nContent-Disposition: form-data; name="file"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\nDATA\r\n--XYZ--\r\n',
		);
	});

	it('cleans file names for the multipart header', () => {
		assert.equal(safeFileName('a"b\r\n.png', 'image/png'), 'ab.png');
		assert.equal(safeFileName('', 'video/mp4'), 'upload.mp4');
		assert.equal(safeFileName('café.jpg', 'image/jpeg'), 'caf_.jpg');
	});
});

describe('generation requests', () => {
	it('builds image requests with model parameters, avatar and LoRA', () => {
		const body = buildImageRequest(
			'gpt-image-2',
			'A red bicycle',
			'4:5',
			{
				quality: 'medium',
				negativePrompt: ' blur ',
				seed: 0,
				imageUrls: 'https://a.com/1.png, https://a.com/2.png',
				avatarId: 'av1',
				avatarReferenceKinds: ['front'],
			},
			{ extra: true },
		);
		assert.deepEqual(body, {
			model: 'gpt-image-2',
			prompt: 'A red bicycle',
			aspectRatio: '4:5',
			imageUrls: ['https://a.com/1.png', 'https://a.com/2.png'],
			modelParams: { quality: 'medium', negative_prompt: 'blur', seed: 0, extra: true },
			avatarId: 'av1',
			avatarReferenceKinds: ['front'],
		});
		const lora = buildImageRequest(
			'nano-banana-2',
			'Portrait',
			'1:1',
			{ loraId: 'l1', loraScale: 1.1 },
			{},
		);
		assert.equal(lora.loraId, 'l1');
		assert.equal(lora.loraScale, 1.1);
		assert.equal(lora.modelParams, undefined);
	});

	it('builds video requests with only the options that were set', () => {
		assert.deepEqual(buildVideoRequest('kling-4.0', 'A wave', 5, '9:16', {}), {
			model: 'kling-4.0',
			prompt: 'A wave',
			duration: 5,
			aspectRatio: '9:16',
		});
		const full = buildVideoRequest('wan-3.0', 'A wave', 5, '16:9', {
			resolution: '1080p',
			generateAudio: false,
			imageUrl: 'https://a.com/s.png',
			endImageUrl: 'https://a.com/e.png',
			seed: 42.4,
		});
		assert.equal(full.generateAudio, false);
		assert.equal(full.seed, 42);
		assert.equal(full.endImageUrl, 'https://a.com/e.png');
	});

	it('builds HeyGen requests without the removed emotion field', () => {
		const body = buildAvatarVideoRequest('x'.repeat(30), 'av', 'talking_photo', 'vo', {
			aspectRatio: '9:16',
			background: '#000000',
			voiceSpeed: 1.2,
		});
		assert.deepEqual(body, {
			script: 'x'.repeat(30),
			avatarId: 'av',
			avatarType: 'talking_photo',
			voiceId: 'vo',
			aspectRatio: '9:16',
			voiceSpeed: 1.2,
			background: '#000000',
		});
		assert.equal('voiceEmotion' in body, false);
	});

	it('builds avatar bodies', () => {
		const body = buildAvatarCreateBody('Ana', 'illustration', 'd3', {
			gender: 'female',
			accessories: [],
			referenceUrls: 'https://a.com/1.jpg',
			referenceMode: 'person',
			userPrompt: ' freckles ',
		});
		assert.deepEqual(body, {
			name: 'Ana',
			renderStyle: 'illustration',
			illustrationDimension: 'd3',
			gender: 'female',
			referenceUrls: ['https://a.com/1.jpg'],
			referenceMode: 'person',
			userPrompt: 'freckles',
		});
		const noRefs = buildAvatarCreateBody('Bo', 'realistic', 'd2', { referenceMode: 'style' });
		assert.deepEqual(noRefs, { name: 'Bo', renderStyle: 'realistic' });
	});
});

describe('normaliseScheduleDate (3.2.0)', () => {
	const fixed = (value: unknown, workflowTimeZone = 'America/Sao_Paulo') =>
		normaliseScheduleDate(value, { fixedValue: true, workflowTimeZone });
	const expression = (value: unknown, workflowTimeZone = 'America/Sao_Paulo') =>
		normaliseScheduleDate(value, { fixedValue: false, workflowTimeZone });

	it('sends a naive date as the team wall clock, with no conversion', () => {
		assert.equal(fixed('2027-01-15T09:00'), '2027-01-15T09:00');
		assert.equal(expression('2027-01-15T09:00'), '2027-01-15T09:00');
		assert.equal(fixed('2027-01-15T09:00', 'Pacific/Auckland'), '2027-01-15T09:00');
	});

	it('keeps seconds and fractions', () => {
		assert.equal(fixed('2027-01-15T09:00:00'), '2027-01-15T09:00:00');
		assert.equal(expression('2027-01-15T09:00:30.123'), '2027-01-15T09:00:30.123');
	});

	it('accepts a space between the day and the time', () => {
		assert.equal(expression('2027-01-15 09:00'), '2027-01-15T09:00');
		assert.equal(expression('  2027-01-15 09:00:00  '), '2027-01-15T09:00:00');
	});

	it('turns Z into +00:00 (exact UTC)', () => {
		assert.equal(expression('2027-01-15T09:00:00Z'), '2027-01-15T09:00:00+00:00');
		assert.equal(expression('2027-01-15T09:00:00.000Z'), '2027-01-15T09:00:00.000+00:00');
		assert.equal(expression('2027-01-15t09:00:00z'), '2027-01-15T09:00:00+00:00');
		// A picked value whose Z is not the workflow zone is an instant too.
		assert.equal(fixed('2027-01-15T09:00:00Z', 'America/Sao_Paulo'), '2027-01-15T09:00:00+00:00');
	});

	it('keeps numeric offsets unchanged', () => {
		for (const value of [
			'2027-01-15T09:00:00-03:00',
			'2027-01-15T09:00:00+05:30',
			'2027-01-15T09:00:00+0530',
			'2027-01-15T09:00:00-0500',
			'2027-01-15T09:00:00+05',
			'2027-01-15T09:00:00 +13:00',
			'2027-01-15T09:00:00+00:00',
		]) {
			assert.equal(expression(value), value);
		}
		assert.equal(fixed('2027-01-15T09:00:00+05:30'), '2027-01-15T09:00:00+05:30');
	});

	it("drops only the workflow zone's own offset from a picked value", () => {
		assert.equal(fixed('2027-01-15T09:00:00-03:00'), '2027-01-15T09:00:00');
		assert.equal(fixed('2027-07-01T09:00:00-04:00', 'America/New_York'), '2027-07-01T09:00:00');
		assert.equal(fixed('2027-01-15T09:00:00-05:00', 'America/New_York'), '2027-01-15T09:00:00');
		assert.equal(fixed('2027-01-15T09:00:00+13:00', 'Pacific/Auckland'), '2027-01-15T09:00:00');
		assert.equal(fixed('2027-01-15T09:00:00Z', 'UTC'), '2027-01-15T09:00:00');
		// Both readings of a fall-back hour are the zone's own offsets.
		assert.equal(fixed('2027-11-07T01:30:00-04:00', 'America/New_York'), '2027-11-07T01:30:00');
		assert.equal(fixed('2027-11-07T01:30:00-05:00', 'America/New_York'), '2027-11-07T01:30:00');
		assert.equal(
			fixed('2027-01-15T09:00:00-04:00', 'America/New_York'),
			'2027-01-15T09:00:00-04:00',
		);
		assert.equal(fixed('2027-01-15T09:00:00-03:00', 'Not/AZone'), '2027-01-15T09:00:00-03:00');
		// From an expression the same offset is an instant and stays.
		assert.equal(expression('2027-01-15T09:00:00-03:00'), '2027-01-15T09:00:00-03:00');
	});

	it('sends Luxon DateTime and Date values as ISO with offset, never a bare Z', () => {
		const luxon = (iso: string) => ({ isLuxonDateTime: true, toISO: () => iso });
		assert.equal(fixed(luxon('2027-01-15T09:00:00.000-03:00')), '2027-01-15T09:00:00-03:00');
		assert.equal(fixed(luxon('2027-01-15T12:00:00.000Z')), '2027-01-15T12:00:00+00:00');
		assert.equal(fixed(luxon('2027-01-15T12:00:00.250Z')), '2027-01-15T12:00:00.250+00:00');
		assert.equal(fixed(new Date('2027-01-15T12:00:00Z')), '2027-01-15T12:00:00+00:00');
		assert.equal(fixed(new Date('2027-01-15T12:00:00.250Z')), '2027-01-15T12:00:00.250+00:00');
		assert.equal(
			expression('[DateTime: 2027-01-15T09:00:00.000-03:00]'),
			'2027-01-15T09:00:00.000-03:00',
		);
	});

	it('refuses empty, date-only and unreadable values', () => {
		for (const value of ['', '   ', undefined, null]) {
			assert.throws(() => fixed(value));
		}
		expect(() => fixed('2027-01-15')).toThrow(/has no time/);
		for (const value of [
			'tomorrow',
			'now',
			'15/01/2027 09:00',
			'2027-01-15T9:00',
			42,
			new Date('x'),
		]) {
			assert.throws(() => expression(value));
		}
		expect(() => fixed({ toISO: () => null })).toThrow();
	});
});
