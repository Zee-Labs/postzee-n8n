import type { INodeProperties } from 'n8n-workflow';
import { PLATFORMS } from '../../shared/posts';
import { locator, simplifyField } from './OtherDescriptions';

const showFor = (operation: string[], extra: Record<string, unknown[]> = {}) => ({
	show: { resource: ['post'], operation, ...extra },
});

const createFor = (platforms: string[]) => showFor(['create'], { platform: platforms });

/** Node versions with the TikTok compliance rules (no preselected privacy, disclosure switch). */
const TIKTOK_COMPLIANCE_VERSION = [{ _cnd: { gte: 2.1 } }];

/** TikTok parameter shown only on some node versions. */
const tiktokFor = (versions: unknown[], extra: Record<string, unknown[]> = {}) =>
	showFor(['create'], { platform: ['tiktok'], '@version': versions, ...extra });

const TIKTOK_PRIVACY_OPTIONS = [
	{ name: 'Everyone', value: 'PUBLIC_TO_EVERYONE' },
	{ name: 'Friends', value: 'MUTUAL_FOLLOW_FRIENDS' },
	{ name: 'Followers', value: 'FOLLOWER_OF_CREATOR' },
	{ name: 'Only Me', value: 'SELF_ONLY' },
];

export const postOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['post'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Publish now, schedule or save a draft on a connected channel',
				action: 'Create a post',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete a scheduled post, draft or failed post on every channel of its send',
				action: 'Delete a post',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get the publication status of a post, with its link once published',
				action: 'Get a post',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of posts planned or published in a date range',
				action: 'Get many posts',
			},
			{
				name: 'Get Trial Reel Results',
				value: 'getTrialResults',
				description: 'Get views, reach and engagement of an Instagram Trial Reel over time',
				action: 'Get trial reel results of a post',
			},
		],
		default: 'create',
	},
];

const createFields: INodeProperties[] = [
	{
		displayName: 'Platform',
		name: 'platform',
		type: 'options',
		options: PLATFORMS.map((platform) => ({ name: platform.name, value: platform.value })),
		default: 'instagram',
		required: true,
		displayOptions: showFor(['create']),
		description: 'Social network of the channel to post on',
	},
	locator('Channel', 'channelId', 'searchChannelsForPlatform', {
		displayOptions: showFor(['create']),
		description:
			'Connected channel to post on. The list shows the channels of the chosen platform.',
		typeOptions: { loadOptionsDependsOn: ['platform'] },
	}),
	{
		displayName: 'Publish',
		name: 'postType',
		type: 'options',
		options: [
			{ name: 'Now', value: 'now', description: 'Send to the network right away' },
			{ name: 'At a Date', value: 'schedule', description: 'Schedule for a date and time' },
			{ name: 'As Draft', value: 'draft', description: 'Save in Postzee without publishing' },
		],
		default: 'now',
		displayOptions: showFor(['create']),
	},
	{
		displayName: 'Date',
		name: 'date',
		type: 'dateTime',
		default: '',
		required: true,
		displayOptions: showFor(['create'], { postType: ['schedule'] }),
		description:
			"Date and time in your Postzee team's time zone (Settings → Preferences), e.g. 2027-01-15T09:00. A value with an offset (-03:00, +00:00 or Z for UTC) is always sent as that exact instant, also when it is the workflow's own offset. Expressions such as {{ $now.plus({ days: 1 }) }} carry the workflow time zone's offset; for the team's local time, drop it: {{ $now.plus({ days: 1 }).set({ hour: 9, minute: 0 }).toFormat(\"yyyy-MM-dd'T'HH:mm\") }}.",
	},
	{
		displayName: 'Content',
		name: 'content',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		displayOptions: showFor(['create']),
		description:
			'Text of the post. HTML is accepted on platforms that support rich text. Can be empty when the post has media.',
	},
	{
		displayName: 'Media',
		name: 'media',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Media',
		default: {},
		displayOptions: showFor(['create']),
		description:
			'Images or videos for the post, from Media > Upload or a finished AI generation (ID and URL). The URL must end in .png, .jpg, .jpeg, .gif, .webp, .mp4, .mov or .webm.',
		options: [
			{
				name: 'items',
				displayName: 'Media',
				values: [
					{
						displayName: 'Media ID',
						name: 'id',
						type: 'string',
						default: '',
						description: 'The "ID" returned by Media > Upload or in "medias" of a finished job',
					},
					{
						displayName: 'Media URL',
						name: 'path',
						type: 'string',
						default: '',
						description: 'The "path" returned by Media > Upload or in "medias" of a finished job',
					},
				],
			},
		],
	},

	// ── Instagram ──
	{
		displayName: 'Instagram Post Type',
		name: 'instagramPostType',
		type: 'options',
		options: [
			{ name: 'Post (Feed or Reel)', value: 'post' },
			{ name: 'Story', value: 'story' },
		],
		default: 'post',
		displayOptions: createFor(['instagram', 'instagram-standalone']),
	},
	{
		displayName: 'Instagram Collaborators',
		name: 'instagramCollaborators',
		type: 'string',
		default: '',
		placeholder: 'e.g. username1, username2',
		displayOptions: createFor(['instagram', 'instagram-standalone']),
		description: 'Usernames to invite as collaborators, separated by commas',
	},
	{
		displayName: 'Instagram Trial Reel',
		name: 'instagramTrialReel',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['instagram', 'instagram-standalone']),
		description:
			'Whether to publish the Reel as a Trial Reel, shown first to people who do not follow the account. Needs a single video, post type "Post", no collaborators and a professional account.',
	},
	{
		displayName: 'Trial Mode',
		name: 'instagramTrialGraduation',
		type: 'options',
		options: [
			{
				name: 'Automatic',
				value: 'SS_PERFORMANCE',
				description: 'Instagram shares it with followers if it performs well in 72 hours',
			},
			{
				name: 'Manual',
				value: 'MANUAL',
				description: 'You decide later and share it from the Instagram app',
			},
		],
		default: 'SS_PERFORMANCE',
		displayOptions: showFor(['create'], {
			platform: ['instagram', 'instagram-standalone'],
			instagramTrialReel: [true],
		}),
	},
	{
		displayName: 'If the Account Cannot Run a Trial',
		name: 'instagramTrialFallback',
		type: 'options',
		options: [
			{
				name: 'Do Not Publish',
				value: 'fail',
				description: 'Nothing is published and the post shows the reason',
			},
			{
				name: 'Publish as a Regular Reel',
				value: 'publish_normal',
				description: 'Visible to followers',
			},
		],
		default: 'fail',
		displayOptions: showFor(['create'], {
			platform: ['instagram', 'instagram-standalone'],
			instagramTrialReel: [true],
		}),
	},

	// ── LinkedIn ──
	{
		displayName: 'Post Images as Carousel',
		name: 'linkedinCarousel',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['linkedin', 'linkedin-page']),
		description: 'Whether to post several images as a swipeable carousel (document post)',
	},

	// ── Facebook ──
	{
		displayName: 'Facebook Link URL',
		name: 'facebookUrl',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com/article',
		displayOptions: createFor(['facebook']),
		description: 'Page shared with a link preview on text and image posts',
	},

	// ── X ──
	{
		displayName: 'X Community URL',
		name: 'xCommunity',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://x.com/i/communities/1493446837214187523',
		displayOptions: createFor(['x']),
		description: 'Post into an X Community instead of the timeline',
	},

	// ── YouTube ──
	{
		displayName: 'YouTube Title',
		name: 'youtubeTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['youtube']),
		description: 'Video title, 2 to 100 characters',
	},
	{
		displayName: 'YouTube Privacy',
		name: 'youtubePrivacy',
		type: 'options',
		options: [
			{ name: 'Public', value: 'public' },
			{ name: 'Unlisted', value: 'unlisted' },
			{ name: 'Private', value: 'private' },
		],
		default: 'public',
		displayOptions: createFor(['youtube']),
	},
	{
		displayName: 'YouTube Tags',
		name: 'youtubeTags',
		type: 'string',
		default: '',
		placeholder: 'e.g. marketing, tutorial',
		displayOptions: createFor(['youtube']),
		description: 'Tags separated by commas',
	},
	{
		displayName: 'Made for Kids',
		name: 'youtubeMadeForKids',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['youtube']),
		description: 'Whether the video is made for kids (YouTube requires this declaration)',
	},
	{
		displayName: 'Contains Altered or Synthetic Content',
		name: 'youtubeSyntheticMedia',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['youtube']),
		description: 'Whether the video has realistic content made or changed with AI',
	},
	{
		displayName: 'Paid Product Placement',
		name: 'youtubePaidPlacement',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['youtube']),
		description: 'Whether the video includes paid promotion',
	},

	// ── TikTok ──
	{
		displayName: 'TikTok Title',
		name: 'tiktokTitle',
		type: 'string',
		default: '',
		displayOptions: createFor(['tiktok']),
		description: 'Optional title, up to 90 characters',
	},
	{
		// Node version 2 keeps its saved default so existing workflows behave the same.
		displayName: 'TikTok Privacy',
		name: 'tiktokPrivacy',
		type: 'options',
		options: TIKTOK_PRIVACY_OPTIONS,
		default: 'PUBLIC_TO_EVERYONE',
		displayOptions: tiktokFor([2]),
		description:
			'Who can watch the video. Pick it on purpose: TikTok asks creators to choose the audience of every post. Options the account does not allow are refused by TikTok.',
	},
	{
		// Node version 2.1: TikTok forbids a preselected audience, so there is no default.
		displayName: 'TikTok Privacy',
		name: 'tiktokPrivacy',
		type: 'options',
		options: TIKTOK_PRIVACY_OPTIONS,
		default: '',
		required: true,
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION),
		description:
			'Who can watch the video. Required, with no preselected value: TikTok requires the creator to choose the audience of every post. Options the account does not allow are refused by TikTok, and branded content cannot be "Only Me".',
	},
	{
		displayName: 'Allow Comments',
		name: 'tiktokComment',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['tiktok']),
		description: 'Whether viewers can comment. Off unless you turn it on, as TikTok requires.',
	},
	{
		displayName: 'Allow Duet',
		name: 'tiktokDuet',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['tiktok']),
		description: 'Whether viewers can make duets (videos only). Off unless you turn it on.',
	},
	{
		displayName: 'Allow Stitch',
		name: 'tiktokStitch',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['tiktok']),
		description: 'Whether viewers can stitch the video (videos only). Off unless you turn it on.',
	},
	{
		displayName: 'Disclose Commercial Content',
		name: 'tiktokDisclose',
		type: 'boolean',
		default: false,
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION),
		description:
			'Whether the video promotes goods or services in exchange for something of value. Your video could promote yourself, a third party, or both. When on, choose Your Brand, Branded Content or both.',
	},
	{
		displayName: 'Your Brand',
		name: 'tiktokOwnBrand',
		type: 'boolean',
		default: false,
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION, { tiktokDisclose: [true] }),
		description:
			'Whether you are promoting yourself or your own business. This content will be classified as Brand Organic and labelled "Promotional content".',
	},
	{
		displayName: 'Branded Content',
		name: 'tiktokBrandedContent',
		type: 'boolean',
		default: false,
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION, { tiktokDisclose: [true] }),
		description:
			'Whether you are promoting another brand or a third party. This content will be classified as Branded Content and labelled "Paid partnership". Branded content cannot be private ("Only Me").',
	},
	{
		displayName: 'Promotes Your Own Brand',
		name: 'tiktokOwnBrand',
		type: 'boolean',
		default: false,
		displayOptions: tiktokFor([2]),
		description:
			'Whether the post promotes yourself or your own business. TikTok labels it "Promotional content".',
	},
	{
		displayName: 'Branded Content (Paid Partnership)',
		name: 'tiktokBrandedContent',
		type: 'boolean',
		default: false,
		displayOptions: tiktokFor([2]),
		description:
			'Whether the post promotes another brand or a third party. TikTok labels it "Paid partnership" and does not allow "Only Me" privacy.',
	},
	{
		displayName: 'Made With AI',
		name: 'tiktokAiGenerated',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['tiktok']),
		description: 'Whether the content was generated or significantly edited with AI',
	},
	{
		displayName: 'Add Music Automatically',
		name: 'tiktokAutoAddMusic',
		type: 'boolean',
		default: false,
		displayOptions: createFor(['tiktok']),
		description: 'Whether TikTok adds music to photo posts',
	},
	{
		displayName: 'TikTok Posting Method',
		name: 'tiktokPostingMethod',
		type: 'options',
		options: [
			{ name: 'Publish Directly', value: 'DIRECT_POST' },
			{
				name: 'Send to TikTok Inbox',
				value: 'UPLOAD',
				description: 'The creator finishes and publishes it in the TikTok app',
			},
		],
		default: 'DIRECT_POST',
		displayOptions: createFor(['tiktok']),
	},
	{
		displayName:
			'By posting, you agree to TikTok\'s <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank">Music Usage Confirmation</a>',
		name: 'tiktokLegalNotice',
		type: 'notice',
		default: '',
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION),
	},
	{
		displayName:
			'By posting branded content, you also agree to TikTok\'s <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank">Branded Content Policy</a>',
		name: 'tiktokLegalNoticeBranded',
		type: 'notice',
		default: '',
		displayOptions: tiktokFor(TIKTOK_COMPLIANCE_VERSION, {
			tiktokDisclose: [true],
			tiktokBrandedContent: [true],
		}),
	},

	// ── Medium ──
	{
		displayName: 'Medium Title',
		name: 'mediumTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['medium']),
	},
	{
		displayName: 'Medium Subtitle',
		name: 'mediumSubtitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['medium']),
	},
	{
		displayName: 'Medium Tags',
		name: 'mediumTags',
		type: 'string',
		default: '',
		displayOptions: createFor(['medium']),
		description: 'Up to 4 tags separated by commas',
	},
	{
		displayName: 'Medium Canonical URL',
		name: 'mediumCanonicalUrl',
		type: 'string',
		default: '',
		displayOptions: createFor(['medium']),
		description: 'Original address of the article, if it was first published elsewhere',
	},
	{
		displayName: 'Medium Publication ID',
		name: 'mediumPublication',
		type: 'string',
		default: '',
		displayOptions: createFor(['medium']),
	},

	// ── Pinterest ──
	{
		displayName: 'Pinterest Board ID',
		name: 'pinterestBoard',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['pinterest']),
		description: 'ID of the board to pin to',
	},
	{
		displayName: 'Pin Title',
		name: 'pinterestTitle',
		type: 'string',
		default: '',
		displayOptions: createFor(['pinterest']),
		description: 'Up to 100 characters',
	},
	{
		displayName: 'Pin Link',
		name: 'pinterestLink',
		type: 'string',
		default: '',
		placeholder: 'e.g. https://example.com',
		displayOptions: createFor(['pinterest']),
		description: 'Page the pin opens',
	},

	// ── Reddit ──
	{
		displayName: 'Subreddit',
		name: 'redditSubreddit',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. n8n',
		displayOptions: createFor(['reddit']),
		description: 'Name of the subreddit, without "r/"',
	},
	{
		displayName: 'Reddit Title',
		name: 'redditTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['reddit']),
	},
	{
		displayName: 'Reddit Post Kind',
		name: 'redditType',
		type: 'options',
		options: [
			{ name: 'Text', value: 'self' },
			{ name: 'Link', value: 'link' },
			{ name: 'Image or Video', value: 'media' },
		],
		default: 'self',
		displayOptions: createFor(['reddit']),
	},
	{
		displayName: 'Reddit Link URL',
		name: 'redditUrl',
		type: 'string',
		default: '',
		required: true,
		displayOptions: showFor(['create'], { platform: ['reddit'], redditType: ['link'] }),
	},
	{
		displayName: 'Reddit Flair ID',
		name: 'redditFlairId',
		type: 'string',
		default: '',
		displayOptions: createFor(['reddit']),
		description: 'Flair to apply, for subreddits that require one',
	},
	{
		displayName: 'Reddit Flair Name',
		name: 'redditFlairName',
		type: 'string',
		default: '',
		displayOptions: createFor(['reddit']),
	},

	// ── Lemmy ──
	{
		displayName: 'Lemmy Community Name',
		name: 'lemmyCommunity',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['lemmy']),
	},
	{
		displayName: 'Lemmy Community ID',
		name: 'lemmyCommunityId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['lemmy']),
		description: 'Numeric ID of the community',
	},
	{
		displayName: 'Lemmy Title',
		name: 'lemmyTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['lemmy']),
	},
	{
		displayName: 'Lemmy Link URL',
		name: 'lemmyUrl',
		type: 'string',
		default: '',
		displayOptions: createFor(['lemmy']),
	},

	// ── Dribbble ──
	{
		displayName: 'Dribbble Title',
		name: 'dribbbleTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['dribbble']),
	},
	{
		displayName: 'Dribbble Team ID',
		name: 'dribbbleTeam',
		type: 'string',
		default: '',
		displayOptions: createFor(['dribbble']),
	},

	// ── Discord / Slack ──
	{
		displayName: 'Discord Channel ID',
		name: 'discordChannelId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['discord']),
		description: 'ID of the Discord text channel to post in',
	},
	{
		displayName: 'Slack Channel ID',
		name: 'slackChannelId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['slack']),
		description: 'ID of the Slack channel to post in',
	},

	// ── Dev.to ──
	{
		displayName: 'Dev.to Title',
		name: 'devtoTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['devto']),
	},
	{
		displayName: 'Dev.to Tags',
		name: 'devtoTags',
		type: 'string',
		default: '',
		displayOptions: createFor(['devto']),
		description: 'Up to 4 lowercase tags separated by commas',
	},
	{
		displayName: 'Dev.to Canonical URL',
		name: 'devtoCanonicalUrl',
		type: 'string',
		default: '',
		displayOptions: createFor(['devto']),
	},
	{
		displayName: 'Dev.to Organization ID',
		name: 'devtoOrganization',
		type: 'string',
		default: '',
		displayOptions: createFor(['devto']),
	},

	// ── Hashnode ──
	{
		displayName: 'Hashnode Title',
		name: 'hashnodeTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['hashnode']),
		description: 'At least 6 characters',
	},
	{
		displayName: 'Hashnode Subtitle',
		name: 'hashnodeSubtitle',
		type: 'string',
		default: '',
		displayOptions: createFor(['hashnode']),
	},
	{
		displayName: 'Hashnode Publication ID',
		name: 'hashnodePublicationId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['hashnode']),
	},
	{
		displayName: 'Hashnode Tag IDs',
		name: 'hashnodeTagIds',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['hashnode']),
		description: 'At least one Hashnode tag ID, separated by commas',
	},
	{
		displayName: 'Hashnode Canonical URL',
		name: 'hashnodeCanonicalUrl',
		type: 'string',
		default: '',
		displayOptions: createFor(['hashnode']),
	},

	// ── WordPress ──
	{
		displayName: 'WordPress Title',
		name: 'wordpressTitle',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['wordpress']),
	},
	{
		displayName: 'WordPress Content Type',
		name: 'wordpressType',
		type: 'options',
		options: [
			{ name: 'Post', value: 'posts' },
			{ name: 'Page', value: 'pages' },
		],
		default: 'posts',
		displayOptions: createFor(['wordpress']),
	},

	// ── Listmonk ──
	{
		displayName: 'Email Subject',
		name: 'listmonkSubject',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['listmonk']),
	},
	{
		displayName: 'Email Preview Text',
		name: 'listmonkPreview',
		type: 'string',
		default: '',
		displayOptions: createFor(['listmonk']),
	},
	{
		displayName: 'Listmonk List ID',
		name: 'listmonkListId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: createFor(['listmonk']),
	},
	{
		displayName: 'Listmonk Template ID',
		name: 'listmonkTemplateId',
		type: 'string',
		default: '',
		displayOptions: createFor(['listmonk']),
	},

	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(['create']),
		options: [
			{
				displayName: 'Extra Settings (JSON)',
				name: 'extraSettings',
				type: 'json',
				default: '{}',
				description:
					'Advanced platform settings merged into the request, for fields this node does not show. See the Postzee API docs.',
			},
			{
				displayName: 'Group ID',
				name: 'group',
				type: 'string',
				default: '',
				description:
					'Postzee group of the post. Leave empty to start a new group; posts that share a group are edited and deleted together.',
			},
			{
				displayName: 'Shorten Links',
				name: 'shortLink',
				type: 'boolean',
				default: false,
				description: 'Whether to replace the links in the text with tracked short links',
			},
			{
				displayName: 'Tags',
				name: 'tags',
				type: 'string',
				default: '',
				description: 'Postzee tags to organise the post, separated by commas',
			},
			{
				displayName: 'Thread / Comments',
				name: 'thread',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Message',
				default: {},
				description:
					'Extra messages published after the main post: a thread on X, Bluesky, Threads and Mastodon, or comments on networks that support them',
				options: [
					{
						name: 'messages',
						displayName: 'Message',
						values: [
							{
								displayName: 'Content',
								name: 'content',
								type: 'string',
								typeOptions: { rows: 3 },
								default: '',
							},
							{
								displayName: 'Media IDs and URLs',
								name: 'media',
								type: 'string',
								default: '',
								placeholder: 'e.g. mediaId|https://cdn.postzee.app/file.jpg',
								description:
									'Optional media for this message, as "ID|URL" pairs separated by commas',
							},
						],
					},
				],
			},
		],
	},
];

export const postFields: INodeProperties[] = [
	...createFields,

	{
		displayName: 'Post ID',
		name: 'postId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: showFor(['get', 'delete', 'getTrialResults']),
		description: 'ID of the post, as returned by Create',
	},
	{
		displayName:
			'This deletes the post on every channel it was scheduled to at the same time. Postzee never deletes a post that is already live on a social network.',
		name: 'deleteNotice',
		type: 'notice',
		default: '',
		displayOptions: showFor(['delete']),
	},
	{
		displayName: 'Remove From Calendar Only (Published Posts)',
		name: 'removeFromCalendarOnly',
		type: 'boolean',
		default: true,
		displayOptions: showFor(['delete']),
		description:
			'Whether to remove a post that is already published from the Postzee calendar (it stays live on the social network). Turn it off to have deleting a published post fail with "already live" instead.',
	},

	{
		displayName: 'Start Date',
		name: 'startDate',
		type: 'dateTime',
		default: '',
		displayOptions: showFor(['getAll']),
		description:
			'Start of the period. Dates without a time zone use the workflow time zone. Not needed when the Day filter is set.',
	},
	{
		displayName: 'End Date',
		name: 'endDate',
		type: 'dateTime',
		default: '',
		displayOptions: showFor(['getAll']),
		description: 'End of the period. Not needed when the Day filter is set.',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: showFor(['getAll']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: showFor(['getAll'], { returnAll: [false] }),
		description: 'Max number of results to return',
	},
	simplifyField('post', ['getAll']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(['getAll']),
		options: [
			{
				displayName: 'Customer Name or ID',
				name: 'customer',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getCustomers' },
				default: '',
				description:
					'Only posts of channels assigned to this customer. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Day',
				name: 'day',
				type: 'dateTime',
				typeOptions: { dateOnly: true },
				default: '',
				placeholder: 'e.g. 2027-01-15',
				description:
					"Only posts of this day in your Postzee team's time zone (Settings → Preferences), as YYYY-MM-DD. Start Date and End Date are then not needed.",
			},
		],
	},
];
