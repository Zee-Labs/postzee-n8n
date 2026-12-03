/**
 * Postzee node, version 1 (flat list of operations). Kept so workflows built
 * with versions 0.x to 2.x of this package keep running unchanged. New
 * workflows use version 2 (resources and operations).
 */
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeProperties,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { readScheduleDate } from '../shared/posts';
import { postzeeApiRequest, type PostzeeContext } from '../shared/transport';
import { buildMultipartBody, resolveUploadType, safeFileName } from '../shared/upload';

/** Same call shape as the 1.x helper (method, path, body, query). */
async function apiRequest(
	this: PostzeeContext,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
	qs?: IDataObject,
	itemIndex?: number,
): Promise<unknown> {
	return await postzeeApiRequest.call(this, method, endpoint, { body, qs, itemIndex });
}

/** The 1.x platform value for Farcaster; the API reports it as "wrapcast". */
const PLATFORM_ALIASES: Record<string, string> = { farcaster: 'wrapcast' };

/** Parameters of version 1, shown only on nodes created with version 1. */
export const v1Properties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		options: [
			{
				name: 'Create Post',
				value: 'createPost',
				description:
					'Schedule or publish a post to one or more social media channels (Instagram, LinkedIn, TikTok, etc.)',
				action: 'Create post',
			},
			{
				name: 'Delete Post',
				value: 'deletePost',
				description: 'Delete a scheduled or published post by its ID',
				action: 'Delete post',
			},
			{
				name: 'Generate Avatar Video (HeyGen)',
				value: 'generateHeygenVideo',
				description: 'Generate a video with a HeyGen avatar',
				action: 'Generate avatar video',
			},
			{
				name: 'Generate Image with AI',
				value: 'generateMedia',
				description:
					'Generate one or more AI images from a text prompt. Supports multiple models (GPT Image, Nano Banana, Ideogram). Returns a jobId to track progress.',
				action: 'Generate image with AI',
			},
			{
				name: 'Generate Video with AI',
				value: 'generateVideo',
				description: 'Generate a video using AI models',
				action: 'Generate video with AI',
			},
			{
				name: 'Get Channels',
				value: 'getIntegrations',
				description:
					'Get all connected social media channels (Instagram, LinkedIn, TikTok, etc.) with their IDs, names, and status',
				action: 'Get channels',
			},
			{
				name: 'Get Instagram Trial Reel Results',
				value: 'getTrialResults',
				description:
					'Get the results of an Instagram Trial Reel (views, reach and more at 1h, 6h, 24h, 48h, 72h and 7 days). Sharing it with followers is done in the Instagram app.',
				action: 'Get instagram trial reel results',
			},
			{
				name: 'Get Posts',
				value: 'getPosts',
				description:
					'Get list of scheduled and published posts with their status, dates, and linked channels',
				action: 'Get posts',
			},
			{
				name: 'Job Status',
				value: 'jobStatus',
				description:
					'Check the status of an AI generation job. Use this in a loop with a Wait node after "Generate Image", "Generate Video" or "Generate from Template" to poll until the media is ready.',
				action: 'Job status',
			},
			{
				name: 'Upload File',
				value: 'uploadFile',
				description:
					'Upload an image or video file to your Postzee media library. Returns a media ID that can be used in Create Post.',
				action: 'Upload file',
			},
		],
		default: 'createPost',
	},
	// CreatePost parameters
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		options: [
			{
				name: 'Draft',
				value: 'draft',
			},
			{
				name: 'Schedule',
				value: 'schedule',
			},
			{
				name: 'Now',
				value: 'now',
			},
		],
		default: 'now',
		required: true,
		description: 'Type of post to create',
	},
	{
		displayName: 'Date',
		name: 'date',
		type: 'dateTime',
		displayOptions: {
			show: {
				operation: ['createPost'],
				type: ['schedule'],
			},
		},
		default: '',
		required: true,
		description:
			"Date and time in your Postzee team's time zone (Settings → Preferences), e.g. 2027-01-15T09:00. A value with an offset (-03:00, +00:00 or Z for UTC) is always sent as that exact instant, also when it is the workflow's own offset. Expressions such as {{ $now.plus({ days: 1 }) }} carry the workflow time zone's offset; for the team's local time, drop it: {{ $now.plus({ days: 1 }).set({ hour: 9, minute: 0 }).toFormat(\"yyyy-MM-dd'T'HH:mm\") }}.",
	},
	{
		displayName: 'Platform',
		name: 'platform',
		type: 'options',
		options: [
			{ name: '--- Select Platform ---', value: '' },
			{ name: 'Bluesky', value: 'bluesky' },
			{ name: 'Dev.to', value: 'devto' },
			{ name: 'Discord', value: 'discord' },
			{ name: 'Dribbble', value: 'dribbble' },
			{ name: 'Facebook Page', value: 'facebook' },
			{ name: 'Farcaster', value: 'farcaster' },
			{ name: 'Hashnode', value: 'hashnode' },
			{ name: 'Instagram (Facebook Business)', value: 'instagram' },
			{ name: 'Instagram (Standalone)', value: 'instagram-standalone' },
			{ name: 'Lemmy', value: 'lemmy' },
			{ name: 'LinkedIn (Personal)', value: 'linkedin' },
			{ name: 'LinkedIn Page', value: 'linkedin-page' },
			{ name: 'Mastodon', value: 'mastodon' },
			{ name: 'Mastodon (Custom Instance)', value: 'mastodon-custom' },
			{ name: 'Medium', value: 'medium' },
			{ name: 'Pinterest', value: 'pinterest' },
			{ name: 'Reddit', value: 'reddit' },
			{ name: 'Slack', value: 'slack' },
			// Threads and Google Business Profile: coming soon in Postzee (not connectable yet).
			{ name: 'TikTok', value: 'tiktok' },
			{ name: 'X (Twitter)', value: 'x' },
			{ name: 'YouTube', value: 'youtube' },
		],
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		default: '',
		required: true,
		description: 'Select the social media platform where you want to post',
	},
	{
		displayName: 'Channel Name or ID',
		name: 'channel',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getChannelsByPlatform',
			loadOptionsDependsOn: ['platform'],
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
			hide: {
				platform: [''],
			},
		},
		default: '',
		required: true,
		placeholder: 'Select a channel...',
		description:
			'Select the channel. Only channels from the selected platform will be shown. If you change the Platform, you must select a new channel from the updated list. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Group',
		name: 'group',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		default: '',
		description:
			'Group ID for editing existing posts. Leave empty to create a new post with auto-generated group ID. Only provide this if you are editing/replacing an existing post.',
		placeholder: 'Leave empty for new posts',
	},
	// Platform-Specific Settings Section
	{
		displayName: 'Platform Settings',
		name: 'platformSettingsNotice',
		type: 'notice',
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
			hide: {
				platform: [''],
				channel: [''],
			},
		},
		default: '',
		description: 'Configure settings specific to the selected platform below',
	},
	// Instagram Settings
	{
		displayName: 'Instagram: Post Type',
		name: 'instagramPostType',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['instagram', 'instagram-standalone'],
			},
			hide: {
				channel: [''],
			},
		},
		options: [
			{
				name: 'Post',
				value: 'post',
			},
			{
				name: 'Story',
				value: 'story',
			},
		],
		default: 'post',
		description: 'Instagram: Type of post (Post or Story)',
	},
	{
		displayName: 'Instagram: Collaborators',
		name: 'instagramCollaborators',
		placeholder: 'Add Collaborator',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['instagram', 'instagram-standalone'],
			},
			hide: {
				channel: [''],
			},
		},
		default: {},
		options: [
			{
				name: 'collaborator',
				displayName: 'Collaborator',
				values: [
					{
						displayName: 'Username',
						name: 'label',
						type: 'string',
						default: '',
						placeholder: '@username',
						description: 'Instagram username (e.g., @username)',
					},
				],
			},
		],
		description: 'Instagram: Collaborators to tag',
	},
	{
		displayName: 'Instagram: Trial Reel',
		name: 'instagramTrialReel',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['instagram', 'instagram-standalone'],
			},
			hide: {
				channel: [''],
			},
		},
		default: false,
		description:
			'Whether to publish the Reel as a Trial Reel, shown mainly to people who do not follow the account yet. Needs a single video, Post type "Post", no collaborators and a professional account with 200+ followers.',
	},
	{
		displayName: 'Instagram: Trial Mode',
		name: 'instagramTrialGraduation',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['instagram', 'instagram-standalone'],
				instagramTrialReel: [true],
			},
		},
		options: [
			{
				name: 'Automatic',
				value: 'SS_PERFORMANCE',
				description: 'Instagram shows it to followers if it does well in the first 72 h',
			},
			{
				name: 'Manual',
				value: 'MANUAL',
				description: 'You decide later and share it from the Instagram app',
			},
		],
		default: 'SS_PERFORMANCE',
	},
	{
		displayName: 'Instagram: If the Account Cannot Run a Trial',
		name: 'instagramTrialFallback',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['instagram', 'instagram-standalone'],
				instagramTrialReel: [true],
			},
		},
		options: [
			{
				name: 'Do Not Publish',
				value: 'fail',
				description: 'Nothing is published and the post shows the reason',
			},
			{
				name: 'Publish as a Regular Reel',
				value: 'publish_normal',
				description: 'Publishes it once as a regular Reel, visible to followers',
			},
		],
		default: 'fail',
	},
	// LinkedIn Settings
	{
		displayName: 'LinkedIn: Post as Image Carousel',
		name: 'linkedinCarousel',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['linkedin', 'linkedin-page'],
			},
			hide: {
				channel: [''],
			},
		},
		default: false,
		description: 'Whether to post multiple images as a carousel',
	},
	// X (Twitter) Settings
	{
		displayName: 'X: Community URL',
		name: 'xCommunity',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['x'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'https://x.com/i/communities/1493446837214187523',
		description: 'X (Twitter): Community URL to post to. Format: https://x.com/i/communities/{ID}.',
	},
	// Facebook Settings
	{
		displayName: 'Facebook: Link URL',
		name: 'facebookUrl',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['facebook'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'https://example.com',
		description: 'Facebook: Optional URL to attach to the post',
	},
	// YouTube Settings
	{
		displayName: 'YouTube: Video Title',
		name: 'youtubeTitle',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['youtube'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'My amazing video',
		description: 'YouTube: Video title (required, max 100 characters)',
	},
	{
		displayName: 'YouTube: Privacy',
		name: 'youtubePrivacy',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['youtube'],
			},
			hide: {
				channel: [''],
			},
		},
		options: [
			{
				name: 'Public',
				value: 'public',
			},
			{
				name: 'Private',
				value: 'private',
			},
			{
				name: 'Unlisted',
				value: 'unlisted',
			},
		],
		default: 'public',
		description: 'YouTube: Video privacy setting',
	},
	{
		displayName: 'YouTube: Tags',
		name: 'youtubeTags',
		placeholder: 'Add Tag',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['youtube'],
			},
			hide: {
				channel: [''],
			},
		},
		default: {},
		options: [
			{
				name: 'tag',
				displayName: 'Tag',
				values: [
					{
						displayName: 'Tag',
						name: 'value',
						type: 'string',
						default: '',
						placeholder: 'technology',
						description: 'YouTube tag',
					},
				],
			},
		],
		description: 'YouTube: Video tags',
	},
	// TikTok Settings
	{
		displayName: 'TikTok: Video Title',
		name: 'tiktokTitle',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['tiktok'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'My TikTok video (max 90 chars)',
		description: 'TikTok: Video title (optional, max 90 characters)',
	},
	{
		displayName: 'TikTok: Privacy Level',
		name: 'tiktokPrivacy',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['tiktok'],
			},
			hide: {
				channel: [''],
			},
		},
		options: [
			{
				name: 'Public to Everyone',
				value: 'PUBLIC_TO_EVERYONE',
			},
			{
				name: 'Mutual Follow Friends',
				value: 'MUTUAL_FOLLOW_FRIENDS',
			},
			{
				name: 'Follower of Creator',
				value: 'FOLLOWER_OF_CREATOR',
			},
			{
				name: 'Self Only',
				value: 'SELF_ONLY',
			},
		],
		default: 'PUBLIC_TO_EVERYONE',
		description: 'TikTok: Privacy level for the video',
	},
	{
		displayName: 'TikTok: Allow Duet',
		name: 'tiktokDuet',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['tiktok'],
			},
			hide: {
				channel: [''],
			},
		},
		default: true,
		description: 'Whether to allow duet',
	},
	{
		displayName: 'TikTok: Allow Stitch',
		name: 'tiktokStitch',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['tiktok'],
			},
			hide: {
				channel: [''],
			},
		},
		default: true,
		description: 'Whether to allow stitch',
	},
	{
		displayName: 'TikTok: Allow Comments',
		name: 'tiktokComment',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['tiktok'],
			},
			hide: {
				channel: [''],
			},
		},
		default: true,
		description: 'Whether to allow comments',
	},
	// Medium Settings
	{
		displayName: 'Medium: Title',
		name: 'mediumTitle',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['medium'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'Article title',
		description: 'Medium: Article title (required)',
	},
	{
		displayName: 'Medium: Subtitle',
		name: 'mediumSubtitle',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['medium'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'Article subtitle',
		description: 'Medium: Article subtitle (required)',
	},
	{
		displayName: 'Medium: Tags',
		name: 'mediumTags',
		placeholder: 'Add Tag',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['medium'],
			},
			hide: {
				channel: [''],
			},
		},
		default: {},
		options: [
			{
				name: 'tag',
				displayName: 'Tag',
				values: [
					{
						displayName: 'Tag',
						name: 'value',
						type: 'string',
						default: '',
						placeholder: 'technology',
						description: 'Medium tag (max 4 tags)',
					},
				],
			},
		],
		description: 'Medium: Article tags (max 4)',
	},
	// Pinterest Settings
	{
		displayName: 'Pinterest: Board',
		name: 'pinterestBoard',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['pinterest'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'Board name',
		description: 'Pinterest: Board name (required)',
	},
	{
		displayName: 'Pinterest: Pin Title',
		name: 'pinterestTitle',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['pinterest'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'Pin title (max 100 chars)',
		description: 'Pinterest: Pin title (optional, max 100 characters)',
	},
	{
		displayName: 'Pinterest: Link',
		name: 'pinterestLink',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['createPost'],
				platform: ['pinterest'],
			},
			hide: {
				channel: [''],
			},
		},
		default: '',
		placeholder: 'https://example.com',
		description: 'Pinterest: Destination link for the pin',
	},
	{
		displayName: 'Tags',
		name: 'tags',
		placeholder: 'Add Tag',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		default: {},
		options: [
			{
				name: 'tag',
				displayName: 'Tag',
				values: [
					{
						displayName: 'Tag Name',
						name: 'tagName',
						type: 'string',
						default: '',
						required: true,
						description:
							'Name of the tag for organizing your post (e.g., "Marketing", "Product", "Announcement")',
						placeholder: 'e.g., Marketing',
					},
				],
			},
		],
		description: 'Tags for organizing and categorizing your posts (max 3 tags)',
	},
	{
		displayName: 'Short Link',
		name: 'shortLink',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		default: false,
		required: true,
		description:
			'Whether to automatically shorten URLs in your post content for better tracking and cleaner appearance',
	},
	{
		displayName: 'Content Items',
		name: 'contentItems',
		placeholder: 'Add Content Item',
		type: 'fixedCollection',
		typeOptions: {
			multipleValues: true,
		},
		displayOptions: {
			show: {
				operation: ['createPost'],
			},
		},
		default: {},
		options: [
			{
				name: 'contentItem',
				displayName: 'Content Item',
				values: [
					{
						displayName: 'Content',
						name: 'content',
						type: 'string',
						typeOptions: {
							rows: 4,
						},
						default: '',
						required: true,
						description: 'Content text',
					},
					{
						displayName: 'ID',
						name: 'id',
						type: 'string',
						default: '',
						placeholder: 'Leave empty for new posts',
						description:
							'Content Item ID. Leave empty for new posts. Only provide this when editing an existing content item to update it instead of creating a new one.',
					},
					{
						displayName: 'Images/Videos',
						name: 'image',
						placeholder: 'Add Image/Video',
						type: 'fixedCollection',
						typeOptions: {
							multipleValues: true,
						},
						default: {},
						options: [
							{
								name: 'imageItem',
								displayName: 'Media',
								values: [
									{
										displayName: 'Media ID',
										name: 'id',
										type: 'string',
										default: '',
										required: true,
										description: 'Media ID returned from Upload File operation',
									},
									{
										displayName: 'Media URL',
										name: 'path',
										type: 'string',
										default: '',
										required: true,
										description: 'URL/path of the uploaded media file',
									},
								],
							},
						],
						description: 'Images and videos for this content item',
					},
				],
			},
		],
		description: 'Content items for your post (text and images)',
	},
	// GetPosts parameters
	{
		displayName: 'Start Date (UTC)',
		name: 'startDate',
		type: 'dateTime',
		displayOptions: {
			show: {
				operation: ['getPosts'],
			},
		},
		default: '',
		required: true,
		description: 'Start date for filtering posts (UTC)',
	},
	{
		displayName: 'End Date (UTC)',
		name: 'endDate',
		type: 'dateTime',
		displayOptions: {
			show: {
				operation: ['getPosts'],
			},
		},
		default: '',
		required: true,
		description: 'End date for filtering posts (UTC)',
	},
	{
		displayName: 'Customer Name or ID',
		name: 'customer',
		type: 'options',
		typeOptions: {
			loadOptionsMethod: 'getCustomers',
		},
		displayOptions: {
			show: {
				operation: ['getPosts'],
			},
		},
		default: '',
		description:
			'Filter posts by customer. Leave as "All Customers" to show posts from all customers. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	// UploadFile parameters
	{
		displayName: 'Binary Property',
		name: 'binaryProperty',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['uploadFile'],
			},
		},
		default: '',
		required: true,
		description: 'Name of the binary property that contains the file data',
	},
	// DeletePost parameters
	{
		displayName: 'Post ID',
		name: 'postId',
		type: 'string',
		displayOptions: {
			show: {
				operation: ['deletePost', 'getTrialResults'],
			},
		},
		default: '',
		required: true,
		description: 'ID of the post (as returned by Create Post)',
	},

	// ── Generate Image with AI parameters ──
	{
		displayName: 'Model',
		name: 'mediaModel',
		type: 'options',
		displayOptions: { show: { operation: ['generateMedia'] } },
		options: [
			{
				name: 'FLUX 1.1 [Pro]',
				value: 'flux-1.1-pro',
				description: 'Fast and consistent — Black Forest Labs',
			},
			{
				name: 'FLUX 1.1 Ultra',
				value: 'flux-1.1-ultra',
				description: '2K resolution — Black Forest Labs',
			},
			{
				name: 'FLUX.2 [Pro]',
				value: 'flux-2-pro',
				description: 'Photorealistic — Black Forest Labs (newest)',
			},
			{ name: 'GPT Image 1', value: 'gpt-image-1', description: 'High quality — OpenAI' },
			{ name: 'GPT Image 1.5', value: 'gpt-image-1.5', description: 'State of the art — OpenAI' },
			{
				name: 'GPT Image 2',
				value: 'gpt-image-2',
				description: 'Next-gen OpenAI — perfect text, 4K, reasoning',
			},
			{
				name: 'GPT Image Mini',
				value: 'gpt-image-1-mini',
				description: 'Most affordable — OpenAI',
			},
			{ name: 'Ideogram V2', value: 'ideogram-v2', description: 'Text in images — legacy' },
			{
				name: 'Ideogram V3',
				value: 'ideogram-v3',
				description: 'Perfect text rendering — 3 quality tiers',
			},
			{ name: 'Nano Banana', value: 'nano-banana', description: 'Basic — Google (cheapest)' },
			{
				name: 'Nano Banana 2',
				value: 'nano-banana-2',
				description: 'Best value — Google Gemini 3.1 Flash',
			},
			{
				name: 'Nano Banana Pro',
				value: 'nano-banana-pro',
				description: 'Premium quality — Google Gemini 3 Pro',
			},
			{
				name: 'Recraft V3',
				value: 'recraft-v3',
				description: '#1 benchmark — vector art, logos, 70+ styles',
			},
			{
				name: 'Recraft V4',
				value: 'recraft-v4',
				description: 'Next-gen — superior composition, image or vector',
			},
			{
				name: 'Recraft V4 Pro',
				value: 'recraft-v4-pro',
				description: 'Premium — auto-style, production-ready for brands',
			},
		],
		default: 'nano-banana',
		required: true,
		description:
			'AI model to use for image generation. Each model has different quality, speed, and cost.',
	},
	{
		displayName: 'Prompt',
		name: 'mediaPrompt',
		type: 'string',
		typeOptions: { rows: 4 },
		displayOptions: { show: { operation: ['generateMedia'] } },
		default: '',
		required: true,
		placeholder: 'A professional photo of a coffee shop with warm lighting',
		description:
			'Describe the image you want to generate. Be specific about style, colors, mood, and composition for better results.',
	},
	{
		displayName: 'Quantity',
		name: 'mediaQuantity',
		type: 'number',
		displayOptions: { show: { operation: ['generateMedia'] } },
		default: 1,
		description:
			'How many images to generate from the same prompt (1-4). Each image will be a unique variation. More than 1 creates a batch group — use Job Status to track progress.',
		typeOptions: { minValue: 1, maxValue: 4 },
	},
	{
		displayName: 'Reference Images',
		name: 'mediaReferenceImages',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, maxValue: 5 },
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: [
					'gpt-image-1',
					'gpt-image-1.5',
					'gpt-image-1-mini',
					'gpt-image-2',
					'nano-banana',
					'nano-banana-2',
					'nano-banana-pro',
					'ideogram-v3',
					'flux-2-pro',
					'flux-1.1-ultra',
					'recraft-v3',
				],
			},
		},
		default: {},
		description:
			'Optional images for the AI to use as visual reference (e.g. brand logos, product photos). The AI will incorporate these into the generated image. Max 5 images.',
		options: [
			{
				name: 'images',
				displayName: 'Image',
				values: [
					{
						displayName: 'Image URL',
						name: 'url',
						type: 'string',
						default: '',
						placeholder: 'https://example.com/my-brand-logo.png',
						description: 'Public URL of the reference image. Must be accessible by the AI service.',
					},
				],
			},
		],
	},
	{
		displayName: 'Aspect Ratio',
		name: 'mediaAspectRatio',
		type: 'options',
		displayOptions: { show: { operation: ['generateMedia'] } },
		options: [
			{ name: '1:1 Square', value: '1:1', description: 'Instagram feed, profile pictures' },
			{ name: '16:9 Landscape', value: '16:9', description: 'YouTube, LinkedIn, X/Twitter' },
			{ name: '2:3 (Portrait)', value: '2:3' },
			{ name: '21:9 (Ultra-Wide)', value: '21:9' },
			{ name: '3:2 (Landscape)', value: '3:2' },
			{ name: '3:4 (Portrait)', value: '3:4' },
			{ name: '4:3 (Landscape)', value: '4:3' },
			{ name: '4:5 (Portrait)', value: '4:5' },
			{ name: '5:4 (Landscape)', value: '5:4' },
			{ name: '9:16 Portrait', value: '9:16', description: 'Stories, Reels, TikTok' },
			{ name: '9:21 (Ultra-Tall)', value: '9:21' },
		],
		default: '1:1',
		description:
			'Aspect ratio of the generated image. Choose based on the platform where you will publish.',
	},

	// ── Model-specific parameters ──
	{
		displayName: 'Rendering Speed',
		name: 'mediaRenderingSpeed',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['ideogram-v3'],
			},
		},
		options: [
			{ name: 'Turbo (Fastest, 60 Credits)', value: 'TURBO' },
			{ name: 'Balanced (120 Credits)', value: 'BALANCED' },
			{ name: 'Quality (Best, 180 Credits)', value: 'QUALITY' },
		],
		default: 'TURBO',
		description: 'Speed/quality tradeoff. Higher quality costs more credits.',
	},
	{
		displayName: 'Style',
		name: 'mediaIdeogramStyle',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['ideogram-v3'],
			},
		},
		options: [
			{ name: 'Anime', value: 'ANIME' },
			{ name: 'Auto', value: 'AUTO' },
			{ name: 'Design', value: 'DESIGN' },
			{ name: 'General', value: 'GENERAL' },
			{ name: 'Realistic', value: 'REALISTIC' },
			{ name: 'Render 3D', value: 'RENDER_3D' },
		],
		default: 'AUTO',
		description: 'Visual style preset for Ideogram V3',
	},
	{
		displayName: 'Negative Prompt',
		name: 'mediaNegativePrompt',
		type: 'string',
		typeOptions: { rows: 2 },
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['ideogram-v3'],
			},
		},
		default: '',
		placeholder: 'blurry, low quality, text artifacts',
		description: 'What to avoid in the generated image (Ideogram V3 only)',
	},
	{
		displayName: 'Expand Prompt',
		name: 'mediaExpandPrompt',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['ideogram-v3'],
			},
		},
		default: true,
		description: 'Whether to let the AI expand and improve your prompt automatically',
	},
	{
		displayName: 'Style',
		name: 'mediaRecraftStyle',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['recraft-v3'],
			},
		},
		options: [
			{ name: 'Realistic Image', value: 'realistic_image' },
			{ name: 'Digital Illustration', value: 'digital_illustration' },
			{ name: 'Vector Illustration (2x Cost)', value: 'vector_illustration' },
			{ name: 'Icon', value: 'icon' },
		],
		default: 'realistic_image',
		description: 'Recraft V3 visual style. Vector styles cost 2x credits.',
	},
	{
		displayName: 'Output Format',
		name: 'mediaRecraftV4OutputFormat',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['recraft-v4', 'recraft-v4-pro'],
			},
		},
		options: [
			{ name: 'Image (Raster)', value: 'image' },
			{ name: 'Vector SVG (2x Cost)', value: 'vector' },
		],
		default: 'image',
		description: 'Output format. Vector produces SVG files and costs 2x credits.',
	},
	{
		displayName: 'Style',
		name: 'mediaRecraftV4Style',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['recraft-v4'],
			},
		},
		options: [
			{ name: 'Cartoon (Vector)', value: 'vector_illustration/cartoon' },
			{ name: 'Digital Illustration', value: 'digital_illustration' },
			{ name: 'Doodle Line Art (Vector)', value: 'vector_illustration/doodle_line_art' },
			{ name: 'Engraving (Vector)', value: 'vector_illustration/engraving' },
			{ name: 'Flat (Vector)', value: 'vector_illustration/flat_2' },
			{ name: 'Kawaii (Vector)', value: 'vector_illustration/kawaii' },
			{ name: 'Line Art (Vector)', value: 'vector_illustration/line_art' },
			{ name: 'Line Circuit (Vector)', value: 'vector_illustration/line_circuit' },
			{ name: 'Linocut (Vector)', value: 'vector_illustration/linocut' },
			{ name: 'Realistic Image', value: 'realistic_image' },
			{ name: 'Seamless (Vector)', value: 'vector_illustration/seamless' },
		],
		default: 'realistic_image',
		description: 'Recraft V4 visual style. V4 Pro auto-selects style (no manual choice).',
	},
	{
		displayName: 'Enhance Prompt',
		name: 'mediaEnhancePrompt',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['flux-1.1-pro', 'flux-1.1-ultra'],
			},
		},
		default: false,
		description: 'Whether to let FLUX enhance the prompt for better results',
	},
	{
		displayName: 'Quality',
		name: 'mediaGptImage2Quality',
		type: 'options',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['gpt-image-2'],
			},
		},
		options: [
			{ name: 'Low (Fastest, Cheapest)', value: 'low' },
			{ name: 'Medium (Balanced)', value: 'medium' },
			{ name: 'High (Best Quality)', value: 'high' },
		],
		default: 'high',
		description:
			'Image quality level. Higher quality costs more credits but produces better results.',
	},
	{
		displayName: 'Raw Mode',
		name: 'mediaRawMode',
		type: 'boolean',
		displayOptions: {
			show: {
				operation: ['generateMedia'],
				mediaModel: ['flux-1.1-ultra'],
			},
		},
		default: false,
		description:
			'Whether to generate in raw mode (less processed, more natural). FLUX 1.1 Ultra only.',
	},

	// ── Generate Video with AI parameters ──
	{
		displayName: 'Model',
		name: 'videoModel',
		type: 'options',
		required: true,
		default: 'veo3.1',
		options: [
			{ name: 'Hunyuan', value: 'hunyuan-video' },
			{ name: 'Kling 2.1 Master', value: 'kling-2.1-master' },
			{ name: 'Kling 2.5 Turbo', value: 'kling-2.5-turbo-pro' },
			{ name: 'Kling 2.6 Pro', value: 'kling-2.6-pro' },
			{ name: 'Kling 3.0', value: 'kling-3.0-pro' },
			{ name: 'Kling O3', value: 'kling-o3-standard' },
			{ name: 'Luma Flash', value: 'luma-ray-2-flash' },
			{ name: 'Luma Ray 2', value: 'luma-ray-2' },
			{ name: 'MiniMax', value: 'minimax-video-01' },
			{ name: 'MiniMax Live', value: 'minimax-video-01-live' },
			{ name: 'PixVerse', value: 'pixverse-v4.5' },
			{ name: 'Seedance 2.0', value: 'seedance-2.0' },
			{ name: 'Seedance Lite', value: 'seedance-1.0-lite' },
			{ name: 'Seedance Pro', value: 'seedance-1.0-pro' },
			{ name: 'Sora 2', value: 'sora-2-t2v' },
			{ name: 'Sora 2 (Image-to-Video)', value: 'sora-2-i2v' },
			{ name: 'Sora 2 Pro', value: 'sora-2-t2v-pro' },
			{ name: 'Sora 2 Pro (Image-to-Video)', value: 'sora-2-i2v-pro' },
			{ name: 'Veo 3.1', value: 'veo3.1' },
			{ name: 'Veo 3.1 (Image-to-Video)', value: 'veo3.1/image-to-video' },
			{ name: 'Veo 3.1 Fast', value: 'veo3.1/fast' },
			{ name: 'Veo 3.1 Fast (Image-to-Video)', value: 'veo3.1/fast/image-to-video' },
			{ name: 'Vidu Q1', value: 'vidu-q1' },
			{ name: 'Wan 2.1', value: 'wan-2.1' },
			{ name: 'Wan 2.1 Pro', value: 'wan-2.1-pro' },
			{ name: 'Wan 2.5', value: 'wan-2.5' },
			{ name: 'Wan Keyframe (First-Last Frame)', value: 'wan-flf2v' },
		],
		displayOptions: { show: { operation: ['generateVideo'] } },
	},
	{
		displayName: 'Prompt',
		name: 'videoPrompt',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		description: 'Describe the video you want to generate',
		displayOptions: { show: { operation: ['generateVideo'] } },
	},
	{
		displayName: 'Duration (Seconds)',
		name: 'videoDuration',
		type: 'number',
		default: 5,
		typeOptions: { minValue: 2, maxValue: 25 },
		description:
			'Duration in seconds. Ranges vary by model: Sora 2 (10-15), Veo 3.1 (4-8), Kling 3.0/O3 (3-15), Kling 2.6/2.5/2.1 (5-10), Luma (5 or 9), Seedance 2.0 (4-15), Seedance Lite/Pro (2-12), PixVerse (5 or 8), Wan 2.1 Pro (5-15). Values outside the model range will be adjusted automatically.',
		displayOptions: { show: { operation: ['generateVideo'] } },
	},
	{
		displayName: 'Aspect Ratio',
		name: 'videoAspectRatio',
		type: 'options',
		default: '16:9',
		options: [
			{ name: '1:1 (Square)', value: '1:1' },
			{ name: '16:9 (Landscape)', value: '16:9' },
			{ name: '2:3 (Portrait)', value: '2:3' },
			{ name: '21:9 (Ultra-Wide)', value: '21:9' },
			{ name: '3:2 (Landscape)', value: '3:2' },
			{ name: '3:4', value: '3:4' },
			{ name: '4:3', value: '4:3' },
			{ name: '4:5 (Portrait)', value: '4:5' },
			{ name: '5:4 (Landscape)', value: '5:4' },
			{ name: '9:16 (Portrait)', value: '9:16' },
			{ name: '9:21 (Ultra-Tall)', value: '9:21' },
		],
		description:
			'Video aspect ratio. Most models support 16:9, 9:16, 1:1. Some also support 4:3, 3:4, 21:9. If the selected ratio is not supported by the model, the API will use the closest available.',
		displayOptions: { show: { operation: ['generateVideo'] } },
	},
	{
		displayName: 'Resolution',
		name: 'videoResolution',
		type: 'options',
		default: '720p',
		options: [
			{ name: '1080p (Full HD)', value: '1080p' },
			{ name: '360p', value: '360p' },
			{ name: '480p', value: '480p' },
			{ name: '4K', value: '4k' },
			{ name: '540p', value: '540p' },
			{ name: '720p (HD)', value: '720p' },
		],
		displayOptions: {
			show: {
				operation: ['generateVideo'],
				videoModel: [
					'veo3.1',
					'veo3.1/fast',
					'veo3.1/image-to-video',
					'veo3.1/fast/image-to-video',
					'luma-ray-2-flash',
					'luma-ray-2',
					'seedance-2.0',
					'pixverse-v4.5',
					'wan-2.5',
					'wan-2.1',
					'hunyuan-video',
				],
			},
		},
	},
	{
		displayName: 'Generate Audio',
		name: 'videoGenerateAudio',
		type: 'boolean',
		default: false,
		description: 'Whether to generate audio with the video (costs extra for some models)',
		displayOptions: {
			show: {
				operation: ['generateVideo'],
				videoModel: [
					'veo3.1',
					'veo3.1/fast',
					'veo3.1/image-to-video',
					'veo3.1/fast/image-to-video',
					'kling-3.0-pro',
					'kling-2.6-pro',
					'kling-2.5-turbo-pro',
					'kling-o3-standard',
					'seedance-2.0',
					'minimax-video-01',
					'minimax-video-01-live',
					'pixverse-v4.5',
				],
			},
		},
	},
	{
		displayName: 'Negative Prompt',
		name: 'videoNegativePrompt',
		type: 'string',
		default: '',
		description: 'What should NOT appear in the video',
		displayOptions: {
			show: {
				operation: ['generateVideo'],
				videoModel: [
					'veo3.1',
					'veo3.1/fast',
					'veo3.1/image-to-video',
					'veo3.1/fast/image-to-video',
					'kling-3.0-pro',
					'kling-2.6-pro',
					'kling-2.5-turbo-pro',
					'kling-o3-standard',
					'kling-2.1-master',
					'pixverse-v4.5',
					'seedance-2.0',
					'wan-2.5',
					'wan-2.1',
				],
			},
		},
	},
	{
		displayName: 'Image URL',
		name: 'videoImageUrl',
		type: 'string',
		default: '',
		description:
			'URL of the source image for image-to-video generation. If the selected model does not support I2V, this field is ignored.',
		displayOptions: { show: { operation: ['generateVideo'] } },
	},

	// ── Generate Avatar Video (HeyGen) parameters ──
	{
		displayName: 'Script',
		name: 'heygenScript',
		type: 'string',
		typeOptions: { rows: 4 },
		required: true,
		default: '',
		description: 'Text for the avatar to speak',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Avatar Type',
		name: 'heygenAvatarType',
		type: 'options',
		required: true,
		default: 'avatar',
		options: [
			{ name: 'Avatar', value: 'avatar' },
			{ name: 'Talking Photo', value: 'talking_photo' },
		],
		description: 'Type of HeyGen avatar to use',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Avatar ID',
		name: 'heygenAvatarId',
		type: 'string',
		required: true,
		default: '',
		description: 'HeyGen Avatar ID (copy from Postzee settings)',
		placeholder: 'e.g. av_abc123...',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Voice ID',
		name: 'heygenVoiceId',
		type: 'string',
		required: true,
		default: '',
		description: 'HeyGen Voice ID (copy from Postzee settings)',
		placeholder: 'e.g. vo_xyz789...',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Speed',
		name: 'heygenSpeed',
		type: 'number',
		default: 1.0,
		description: 'Speech speed (0.5 to 1.5)',
		typeOptions: { minValue: 0.5, maxValue: 1.5 },
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Pitch',
		name: 'heygenPitch',
		type: 'number',
		default: 0,
		description: 'Voice pitch adjustment (-50 to 50)',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Emotion',
		name: 'heygenEmotion',
		type: 'options',
		default: 'neutral',
		options: [
			{ name: 'Neutral', value: 'neutral' },
			{ name: 'Happy', value: 'happy' },
			{ name: 'Serious', value: 'serious' },
			{ name: 'Friendly', value: 'friendly' },
		],
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Background',
		name: 'heygenBackground',
		type: 'string',
		default: '',
		description: 'Background image or video URL',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Aspect Ratio',
		name: 'heygenAspectRatio',
		type: 'options',
		default: '16:9',
		options: [
			{ name: '16:9 (Landscape)', value: '16:9' },
			{ name: '9:16 (Portrait)', value: '9:16' },
		],
		description: 'Video aspect ratio. Use 9:16 for TikTok, Reels and Shorts.',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},
	{
		displayName: 'Enable Captions',
		name: 'heygenCaptions',
		type: 'boolean',
		default: false,
		description: 'Whether to add auto-generated captions to the video',
		displayOptions: { show: { operation: ['generateHeygenVideo'] } },
	},

	// ── Job Status parameters ──
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		displayOptions: { show: { operation: ['jobStatus'] } },
		default: '={{$json.jobId}}',
		required: true,

		description:
			'The jobId returned by "Generate Image with AI" or "Generate from Template". Use this in a loop with a Wait node to poll until status is "success" or "complete". The response includes the generated media URLs when ready.',
	},
];

export const v1LoadOptions = {
	async getChannelsByPlatform(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const selected = this.getNodeParameter('platform') as string;
		if (!selected) return [];
		const platform = PLATFORM_ALIASES[selected] ?? selected;
		const channels = (await apiRequest.call(this, 'GET', '/channels')) as IDataObject[];
		return (Array.isArray(channels) ? channels : [])
			.filter((channel) => channel.platform === platform)
			.map((channel) => {
				const customer = channel.customer as IDataObject | undefined;
				const customerInfo = customer ? ` (${String(customer.name)})` : '';
				return {
					name: `${String(channel.platform)} - ${String(channel.name)}${customerInfo}`,
					value: String(channel.id),
				};
			});
	},
};

export async function executeV1(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	const items = this.getInputData();
	const returnData: INodeExecutionData[] = [];

	for (let i = 0; i < items.length; i++) {
		const operation = this.getNodeParameter('operation', i) as string;
		try {
			let responseData: unknown;

			if (operation === 'createPost') {
				const type = this.getNodeParameter('type', i) as string;
				const shortLink = this.getNodeParameter('shortLink', i) as boolean;
				// Only a scheduled post carries a date (3.2.0): the team wall clock or
				// an exact instant, see normaliseScheduleDate.
				const date = type === 'schedule' ? readScheduleDate.call(this, 'date', i) : undefined;
				const selected = this.getNodeParameter('platform', i) as string;
				const platform = PLATFORM_ALIASES[selected] ?? selected;
				const channelId = this.getNodeParameter('channel', i) as string;
				const group = this.getNodeParameter('group', i, '') as string;
				const tagsParam = this.getNodeParameter('tags', i, {}) as IDataObject;
				const contentItemsParam = this.getNodeParameter('contentItems', i, {}) as IDataObject;

				const tags = Array.isArray(tagsParam.tag)
					? (tagsParam.tag as IDataObject[]).map((tag) => ({
							value: tag.tagName,
							label: tag.tagName,
						}))
					: [];

				const settings: IDataObject = { __type: platform };

				if (platform === 'instagram' || platform === 'instagram-standalone') {
					const postType = this.getNodeParameter('instagramPostType', i, 'post') as string;
					settings.post_type = postType === 'story' ? 'story' : 'post';
					const collaborators = this.getNodeParameter(
						'instagramCollaborators',
						i,
						{},
					) as IDataObject;
					settings.collaborators = Array.isArray(collaborators.collaborator)
						? collaborators.collaborator
						: [];
					if (this.getNodeParameter('instagramTrialReel', i, false) === true) {
						settings.trial_reel = true;
						settings.trial_graduation = this.getNodeParameter(
							'instagramTrialGraduation',
							i,
							'SS_PERFORMANCE',
						) as string;
						settings.trial_fallback = this.getNodeParameter(
							'instagramTrialFallback',
							i,
							'fail',
						) as string;
					}
				} else if (platform === 'linkedin' || platform === 'linkedin-page') {
					if (this.getNodeParameter('linkedinCarousel', i, false)) {
						settings.post_as_images_carousel = true;
					}
				} else if (platform === 'x') {
					const community = this.getNodeParameter('xCommunity', i, '') as string;
					if (community) settings.community = community;
				} else if (platform === 'facebook') {
					const url = this.getNodeParameter('facebookUrl', i, '') as string;
					if (url) settings.url = url;
				} else if (platform === 'youtube') {
					settings.title = this.getNodeParameter('youtubeTitle', i, '');
					settings.type = this.getNodeParameter('youtubePrivacy', i, 'public');
					const youtubeTags = this.getNodeParameter('youtubeTags', i, {}) as IDataObject;
					settings.tags = Array.isArray(youtubeTags.tag)
						? (youtubeTags.tag as IDataObject[]).map((tag) => ({
								value: tag.value,
								label: tag.value,
							}))
						: [];
				} else if (platform === 'tiktok') {
					const title = this.getNodeParameter('tiktokTitle', i, '') as string;
					if (title) settings.title = title;
					settings.privacy_level = this.getNodeParameter('tiktokPrivacy', i, 'PUBLIC_TO_EVERYONE');
					settings.duet = this.getNodeParameter('tiktokDuet', i, true);
					settings.stitch = this.getNodeParameter('tiktokStitch', i, true);
					settings.comment = this.getNodeParameter('tiktokComment', i, true);
					settings.autoAddMusic = 'no';
					settings.brand_content_toggle = false;
					settings.brand_organic_toggle = false;
					settings.content_posting_method = 'DIRECT_POST';
				} else if (platform === 'medium') {
					settings.title = this.getNodeParameter('mediumTitle', i, '');
					settings.subtitle = this.getNodeParameter('mediumSubtitle', i, '');
					const mediumTags = this.getNodeParameter('mediumTags', i, {}) as IDataObject;
					settings.tags = Array.isArray(mediumTags.tag)
						? (mediumTags.tag as IDataObject[]).map((tag) => ({
								value: tag.value,
								label: tag.value,
							}))
						: [];
				} else if (platform === 'pinterest') {
					settings.board = this.getNodeParameter('pinterestBoard', i, '');
					const title = this.getNodeParameter('pinterestTitle', i, '') as string;
					if (title) settings.title = title;
					const link = this.getNodeParameter('pinterestLink', i, '') as string;
					if (link) settings.link = link;
				}

				const value = Array.isArray(contentItemsParam.contentItem)
					? (contentItemsParam.contentItem as IDataObject[]).map((item) => {
							const image = item.image as IDataObject | undefined;
							return {
								content: item.content,
								id: item.id || '',
								image: Array.isArray(image?.imageItem)
									? (image.imageItem as IDataObject[]).map((img) => ({
											id: img.id,
											path: img.path,
										}))
									: [],
							};
						})
					: [];

				const body: IDataObject = {
					type,
					shortLink,
					...(date !== undefined ? { date } : {}),
					tags,
					posts: [{ channel: { id: channelId }, value, group: group || '', settings }],
				};
				responseData = await apiRequest.call(this, 'POST', '/posts', body, undefined, i);
			} else if (operation === 'getPosts') {
				const customer = this.getNodeParameter('customer', i) as string;
				const query: IDataObject = {
					startDate: this.getNodeParameter('startDate', i) as string,
					endDate: this.getNodeParameter('endDate', i) as string,
				};
				if (customer) query.customer = customer;
				responseData = await apiRequest.call(this, 'GET', '/posts', undefined, query, i);
			} else if (operation === 'uploadFile') {
				const binaryPropertyName = this.getNodeParameter('binaryProperty', i) as string;
				const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
				const fileType = resolveUploadType(binaryData.mimeType, binaryData.fileName);
				if (!fileType) {
					throw new NodeOperationError(
						this.getNode(),
						`Postzee does not accept "${binaryData.mimeType || 'unknown'}" files`,
						{ itemIndex: i, description: 'Accepted: JPG, PNG, WEBP, GIF, MP4, MOV and WEBM.' },
					);
				}
				const dataBuffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
				const multipart = buildMultipartBody(
					dataBuffer,
					safeFileName(binaryData.fileName, fileType.mime),
					fileType.mime,
				);
				responseData = await postzeeApiRequest.call(this, 'POST', '/upload', {
					body: multipart.body,
					headers: { 'Content-Type': multipart.contentType },
					isUpload: true,
					itemIndex: i,
				});
			} else if (operation === 'getIntegrations') {
				responseData = await apiRequest.call(this, 'GET', '/channels', undefined, undefined, i);
			} else if (operation === 'getTrialResults') {
				const postId = encodeURIComponent(this.getNodeParameter('postId', i) as string);
				responseData = await apiRequest.call(
					this,
					'GET',
					`/posts/${postId}/trial-results`,
					undefined,
					undefined,
					i,
				);
			} else if (operation === 'deletePost') {
				const postId = encodeURIComponent(this.getNodeParameter('postId', i) as string);
				responseData = await apiRequest.call(
					this,
					'DELETE',
					`/posts/${postId}`,
					undefined,
					undefined,
					i,
				);
			} else if (operation === 'generateMedia') {
				const model = this.getNodeParameter('mediaModel', i) as string;
				const refImagesData = this.getNodeParameter('mediaReferenceImages', i, {}) as {
					images?: Array<{ url: string }>;
				};
				const imageUrls = (refImagesData.images || [])
					.map((img) => img.url)
					.filter((url) => url && url.length > 0);

				const modelParams: IDataObject = {};
				if (model === 'ideogram-v3') {
					modelParams.rendering_speed = this.getNodeParameter(
						'mediaRenderingSpeed',
						i,
						'TURBO',
					) as string;
					const style = this.getNodeParameter('mediaIdeogramStyle', i, 'AUTO') as string;
					if (style !== 'AUTO') modelParams.style = style;
					const negPrompt = this.getNodeParameter('mediaNegativePrompt', i, '') as string;
					if (negPrompt) modelParams.negative_prompt = negPrompt;
					modelParams.expand_prompt = this.getNodeParameter(
						'mediaExpandPrompt',
						i,
						true,
					) as boolean;
				}
				if (model === 'recraft-v3') {
					modelParams.style = this.getNodeParameter(
						'mediaRecraftStyle',
						i,
						'realistic_image',
					) as string;
				}
				if (model === 'recraft-v4' || model === 'recraft-v4-pro') {
					modelParams.outputFormat = this.getNodeParameter(
						'mediaRecraftV4OutputFormat',
						i,
						'image',
					) as string;
					if (model === 'recraft-v4') {
						modelParams.style = this.getNodeParameter(
							'mediaRecraftV4Style',
							i,
							'realistic_image',
						) as string;
					}
				}
				if (model === 'gpt-image-2') {
					modelParams.quality = this.getNodeParameter('mediaGptImage2Quality', i, 'high') as string;
				}
				if (model === 'flux-1.1-pro' || model === 'flux-1.1-ultra') {
					if (this.getNodeParameter('mediaEnhancePrompt', i, false))
						modelParams.enhance_prompt = true;
				}
				if (model === 'flux-1.1-ultra') {
					if (this.getNodeParameter('mediaRawMode', i, false)) modelParams.raw = true;
				}

				const body: IDataObject = {
					model,
					prompt: this.getNodeParameter('mediaPrompt', i) as string,
					quantity: this.getNodeParameter('mediaQuantity', i, 1) as number,
					aspectRatio: this.getNodeParameter('mediaAspectRatio', i, '1:1') as string,
				};
				if (imageUrls.length > 0) body.imageUrls = imageUrls;
				if (Object.keys(modelParams).length > 0) body.modelParams = modelParams;
				responseData = await apiRequest.call(this, 'POST', '/generate-media', body, undefined, i);
			} else if (operation === 'generateVideo') {
				const body: IDataObject = {
					model: this.getNodeParameter('videoModel', i) as string,
					prompt: this.getNodeParameter('videoPrompt', i) as string,
					duration: this.getNodeParameter('videoDuration', i, 5) as number,
					aspectRatio: this.getNodeParameter('videoAspectRatio', i, '16:9') as string,
				};
				const resolution = this.getNodeParameter('videoResolution', i, '') as string;
				if (resolution) body.resolution = resolution;
				if (this.getNodeParameter('videoGenerateAudio', i, false) === true)
					body.generateAudio = true;
				const negativePrompt = this.getNodeParameter('videoNegativePrompt', i, '') as string;
				if (negativePrompt) body.negativePrompt = negativePrompt;
				const imageUrl = this.getNodeParameter('videoImageUrl', i, '') as string;
				if (imageUrl) body.imageUrl = imageUrl;
				responseData = await apiRequest.call(
					this,
					'POST',
					'/generate-video-ai',
					body,
					undefined,
					i,
				);
			} else if (operation === 'generateHeygenVideo') {
				const body: IDataObject = {
					script: this.getNodeParameter('heygenScript', i) as string,
					avatarId: this.getNodeParameter('heygenAvatarId', i) as string,
					voiceId: this.getNodeParameter('heygenVoiceId', i) as string,
					avatarType: this.getNodeParameter('heygenAvatarType', i, 'avatar') as string,
				};
				const speed = this.getNodeParameter('heygenSpeed', i, 1) as number;
				if (speed !== 1) body.voiceSpeed = speed;
				const pitch = this.getNodeParameter('heygenPitch', i, 0) as number;
				if (pitch !== 0) body.voicePitch = pitch;
				// Emotion is no longer supported by HeyGen voices; the field is kept for old workflows and ignored.
				const background = this.getNodeParameter('heygenBackground', i, '') as string;
				if (background) body.background = background;
				const aspectRatio = this.getNodeParameter('heygenAspectRatio', i, '16:9') as string;
				if (aspectRatio !== '16:9') body.aspectRatio = aspectRatio;
				if (this.getNodeParameter('heygenCaptions', i, false) === true) body.captions = true;
				responseData = await apiRequest.call(
					this,
					'POST',
					'/generate-heygen-video',
					body,
					undefined,
					i,
				);
			} else if (operation === 'jobStatus') {
				const jobId = encodeURIComponent(this.getNodeParameter('jobId', i) as string);
				responseData = await apiRequest.call(
					this,
					'GET',
					`/jobs/${jobId}/status`,
					undefined,
					undefined,
					i,
				);
			} else {
				throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}"`, {
					itemIndex: i,
				});
			}

			const list = Array.isArray(responseData)
				? (responseData as IDataObject[])
				: [(responseData ?? { success: true }) as IDataObject];
			for (const json of list) {
				returnData.push({ json, pairedItem: { item: i } });
			}
		} catch (error) {
			if (this.continueOnFail()) {
				returnData.push({
					json: { error: true, message: (error as Error).message, operation },
					pairedItem: { item: i },
				});
				continue;
			}
			if (error instanceof NodeApiError) {
				// Hands back the same error (already mapped by the transport).
				throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
			}
			throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
		}
	}

	return [returnData];
}
