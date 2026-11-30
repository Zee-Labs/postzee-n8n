import {
	IExecuteFunctions,
	IDataObject,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	NodeOperationError,
} from 'n8n-workflow';
import { postzeeApiRequest } from './GenericFunctions';

export class Postzee implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postzee',
		name: 'postzee',
		// eslint-disable-next-line n8n-nodes-base/node-class-description-icon-not-svg
		icon: 'file:postzee.png',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] === "createPost" ? "Create Post" : $parameter["operation"] === "getPosts" ? "Get Posts" : $parameter["operation"] === "deletePost" ? "Delete Post" : $parameter["operation"] === "getIntegrations" ? "Get Channels" : $parameter["operation"] === "uploadFile" ? "Upload File" : $parameter["operation"] === "generateMedia" ? "Generate Image" : $parameter["operation"] === "generateVideo" ? "Generate Video" : $parameter["operation"] === "generateHeygenVideo" ? "HeyGen Avatar Video" : $parameter["operation"] === "jobStatus" ? "Job Status" : "Postzee"}}',
		description: 'Consume Postzee API',
		defaults: {
			name: 'Postzee',
		},
		inputs: ['main'],
		outputs: ['main'],
		credentials: [
			{
				name: 'postzeeApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Create Post',
						value: 'createPost',
						description: 'Schedule or publish a post to one or more social media channels (Instagram, LinkedIn, TikTok, etc.)',
						action: 'Create post',
					},
					{
						name: 'Delete Post',
						value: 'deletePost',
						description: 'Delete a scheduled or published post by its ID',
						action: 'Delete post',
					},
					/* FEATURE FLAG: Templates disabled for this release
					{
						name: 'Generate From Template',
						value: 'generateFromTemplate',
						description: 'Generate images or carousels from a Postzee template. Supports AI-generated content, manual texts, or fully manual mode. Returns a jobId to track progress.',
						action: 'Generate from template',
					},
					*/
					{
						name: 'Generate Avatar Video (HeyGen)',
						value: 'generateHeygenVideo',
						description: 'Generate a video with a HeyGen avatar',
						action: 'Generate avatar video',
					},
					{
						name: 'Generate Image with AI',
						value: 'generateMedia',
						description: 'Generate one or more AI images from a text prompt. Supports multiple models (GPT Image, Nano Banana, Ideogram). Returns a jobId to track progress.',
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
						description: 'Get all connected social media channels (Instagram, LinkedIn, TikTok, etc.) with their IDs, names, and status',
						action: 'Get channels',
					},
					{
						name: 'Get Instagram Trial Reel Results',
						value: 'getTrialResults',
						description: 'Get the results of an Instagram Trial Reel (views, reach and more at 1h, 6h, 24h, 48h, 72h and 7 days). Sharing it with followers is done in the Instagram app.',
						action: 'Get instagram trial reel results',
					},
					{
						name: 'Get Posts',
						value: 'getPosts',
						description: 'Get list of scheduled and published posts with their status, dates, and linked channels',
						action: 'Get posts',
					},
					{
						name: 'Job Status',
						value: 'jobStatus',
						description: 'Check the status of an AI generation job. Use this in a loop with a Wait node after "Generate Image", "Generate Video" or "Generate from Template" to poll until the media is ready.',
						action: 'Job status',
					},
					{
						name: 'Upload File',
						value: 'uploadFile',
						description: 'Upload an image or video file to your Postzee media library. Returns a media ID that can be used in Create Post.',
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
				description: 'Date and time to schedule the post',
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
				description: 'Select the channel. Only channels from the selected platform will be shown. ⚠️ If you change the Platform, you must select a new channel from the updated list. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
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
				description: 'Group ID for editing existing posts. Leave empty to create a new post with auto-generated group ID. Only provide this if you are editing/replacing an existing post.',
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
								description: 'Name of the tag for organizing your post (e.g., "Marketing", "Product", "Announcement")',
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
				description: 'Whether to automatically shorten URLs in your post content for better tracking and cleaner appearance',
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
								description: 'Content Item ID. Leave empty for new posts. Only provide this when editing an existing content item to update it instead of creating a new one.',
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
				description: 'Filter posts by customer. Leave as "All Customers" to show posts from all customers. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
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
					{ name: 'FLUX 1.1 [Pro]', value: 'flux-1.1-pro', description: 'Fast and consistent — Black Forest Labs' },
					{ name: 'FLUX 1.1 Ultra', value: 'flux-1.1-ultra', description: '2K resolution — Black Forest Labs' },
					{ name: 'FLUX.2 [Pro]', value: 'flux-2-pro', description: 'Photorealistic — Black Forest Labs (newest)' },
					{ name: 'GPT Image 1', value: 'gpt-image-1', description: 'High quality — OpenAI' },
					{ name: 'GPT Image 1.5', value: 'gpt-image-1.5', description: 'State of the art — OpenAI' },
					{ name: 'GPT Image Mini', value: 'gpt-image-1-mini', description: 'Most affordable — OpenAI' },
					{ name: 'Ideogram V2', value: 'ideogram-v2', description: 'Text in images — legacy' },
					{ name: 'Ideogram V3', value: 'ideogram-v3', description: 'Perfect text rendering — 3 quality tiers' },
					{ name: 'Nano Banana', value: 'nano-banana', description: 'Basic — Google (cheapest)' },
					{ name: 'Nano Banana 2', value: 'nano-banana-2', description: 'Best value — Google Gemini 3.1 Flash' },
					{ name: 'Nano Banana Pro', value: 'nano-banana-pro', description: 'Premium quality — Google Gemini 3 Pro' },
					{ name: 'Recraft V3', value: 'recraft-v3', description: '#1 benchmark — vector art, logos, 70+ styles' },
					{ name: 'Recraft V4', value: 'recraft-v4', description: 'Next-gen — superior composition, image or vector' },
					{ name: 'Recraft V4 Pro', value: 'recraft-v4-pro', description: 'Premium — auto-style, production-ready for brands' },
					{ name: 'GPT Image 2', value: 'gpt-image-2', description: 'Next-gen OpenAI — perfect text, 4K, reasoning' },
				],
				default: 'nano-banana',
				required: true,
				description: 'AI model to use for image generation. Each model has different quality, speed, and cost.',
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
				description: 'Describe the image you want to generate. Be specific about style, colors, mood, and composition for better results.',
			},
			{
				displayName: 'Quantity',
				name: 'mediaQuantity',
				type: 'number',
				displayOptions: { show: { operation: ['generateMedia'] } },
				default: 1,
				description: 'How many images to generate from the same prompt (1-4). Each image will be a unique variation. More than 1 creates a batch group — use Job Status to track progress.',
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
						mediaModel: ['gpt-image-1', 'gpt-image-1.5', 'gpt-image-1-mini', 'gpt-image-2', 'nano-banana', 'nano-banana-2', 'nano-banana-pro', 'ideogram-v3', 'flux-2-pro', 'flux-1.1-ultra', 'recraft-v3'],
					},
				},
				default: {},
				description: 'Optional images for the AI to use as visual reference (e.g. brand logos, product photos). The AI will incorporate these into the generated image. Max 5 images.',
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
				description: 'Aspect ratio of the generated image. Choose based on the platform where you will publish.',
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
					{ name: 'Realistic Image', value: 'realistic_image' },
					{ name: 'Digital Illustration', value: 'digital_illustration' },
					{ name: 'Cartoon (Vector)', value: 'vector_illustration/cartoon' },
					{ name: 'Doodle Line Art (Vector)', value: 'vector_illustration/doodle_line_art' },
					{ name: 'Engraving (Vector)', value: 'vector_illustration/engraving' },
					{ name: 'Flat (Vector)', value: 'vector_illustration/flat_2' },
					{ name: 'Kawaii (Vector)', value: 'vector_illustration/kawaii' },
					{ name: 'Line Art (Vector)', value: 'vector_illustration/line_art' },
					{ name: 'Line Circuit (Vector)', value: 'vector_illustration/line_circuit' },
					{ name: 'Linocut (Vector)', value: 'vector_illustration/linocut' },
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
					{ name: 'Low (fastest, cheapest)', value: 'low' },
					{ name: 'Medium (balanced)', value: 'medium' },
					{ name: 'High (best quality)', value: 'high' },
				],
				default: 'high',
				description: 'Image quality level. Higher quality costs more credits but produces better results.',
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
				description: 'Whether to generate in raw mode (less processed, more natural). FLUX 1.1 Ultra only.',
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
				description: 'Duration in seconds. Ranges vary by model: Sora 2 (10-15), Veo 3.1 (4-8), Kling 3.0/O3 (3-15), Kling 2.6/2.5/2.1 (5-10), Luma (5 or 9), Seedance 2.0 (4-15), Seedance Lite/Pro (2-12), PixVerse (5 or 8), Wan 2.1 Pro (5-15). Values outside the model range will be adjusted automatically.',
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
				description: 'Video aspect ratio. Most models support 16:9, 9:16, 1:1. Some also support 4:3, 3:4, 21:9. If the selected ratio is not supported by the model, the API will use the closest available.',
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
				displayOptions: { show: { operation: ['generateVideo'], videoModel: ['veo3.1', 'veo3.1/fast', 'veo3.1/image-to-video', 'veo3.1/fast/image-to-video', 'luma-ray-2-flash', 'luma-ray-2', 'seedance-2.0', 'pixverse-v4.5', 'wan-2.5', 'wan-2.1', 'hunyuan-video'] } },
			},
			{
				displayName: 'Generate Audio',
				name: 'videoGenerateAudio',
				type: 'boolean',
				default: false,
				description: 'Whether to generate audio with the video (costs extra for some models)',
				displayOptions: { show: { operation: ['generateVideo'], videoModel: ['veo3.1', 'veo3.1/fast', 'veo3.1/image-to-video', 'veo3.1/fast/image-to-video', 'kling-3.0-pro', 'kling-2.6-pro', 'kling-2.5-turbo-pro', 'kling-o3-standard', 'seedance-2.0', 'minimax-video-01', 'minimax-video-01-live', 'pixverse-v4.5'] } },
			},
			{
				displayName: 'Negative Prompt',
				name: 'videoNegativePrompt',
				type: 'string',
				default: '',
				description: 'What should NOT appear in the video',
				displayOptions: { show: { operation: ['generateVideo'], videoModel: ['veo3.1', 'veo3.1/fast', 'veo3.1/image-to-video', 'veo3.1/fast/image-to-video', 'kling-3.0-pro', 'kling-2.6-pro', 'kling-2.5-turbo-pro', 'kling-o3-standard', 'kling-2.1-master', 'pixverse-v4.5', 'seedance-2.0', 'wan-2.5', 'wan-2.1'] } },
			},
			{
				displayName: 'Image URL',
				name: 'videoImageUrl',
				type: 'string',
				default: '',
				description: 'URL of the source image for image-to-video generation. If the selected model does not support I2V, this field is ignored.',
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
				// eslint-disable-next-line n8n-nodes-base/node-param-description-miscased-id
				description: 'The jobId returned by "Generate Image with AI" or "Generate from Template". Use this in a loop with a Wait node to poll until status is "success" or "complete". The response includes the generated media URLs when ready.',
			},

			/* FEATURE FLAG: Templates disabled for this release
			// ── Generate from Template parameters ──
			{
				displayName: 'Template Source',
				name: 'templateSource',
				type: 'options',
				displayOptions: { show: { operation: ['generateFromTemplate'] } },
				options: [
					{ name: 'Select From My Templates', value: 'select', description: 'Choose from your saved templates' },
					{ name: 'Enter Template ID', value: 'manual', description: 'Paste a template ID directly (your own or a public template)' },
				],
				default: 'select',
				description: 'How to specify which template to use. You can find template IDs in the Template Studio.',
			},
			{
				displayName: 'Template Name or ID',
				name: 'templateSelect',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getTemplates' },
				displayOptions: { show: { operation: ['generateFromTemplate'], templateSource: ['select'] } },
				default: '',
				required: true,
				description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Template ID',
				name: 'templateId',
				type: 'string',
				displayOptions: { show: { operation: ['generateFromTemplate'], templateSource: ['manual'] } },
				default: '',
				required: true,
				placeholder: '01cdd00c-1234-5678-abcd-ef1234567890',
				// eslint-disable-next-line n8n-nodes-base/node-param-description-miscased-id
				description: 'ID of the template. You can copy this from the Template Studio detail modal (click the copy icon next to the ID).',
			},
			{
				displayName: 'Generation Mode',
				name: 'generationMode',
				type: 'options',
				displayOptions: { show: { operation: ['generateFromTemplate'] } },
				options: [
					{ name: 'AI Generates Everything', value: 'ai', description: 'Provide a prompt — AI creates all texts and images automatically' },
					{ name: 'Manual Texts + AI Images', value: 'slots-with-ai-images', description: 'You write the texts, AI generates only the images' },
					{ name: 'Manual Texts + External Images', value: 'slots-with-external-images', description: 'You provide texts and image URLs — no AI cost for images' },
					{ name: 'Fully Manual', value: 'manual', description: 'You provide everything — Postzee only assembles and renders the template' },
				],
				default: 'ai',
				description: 'Controls how content is generated. "AI Generates Everything" is the simplest — just provide a prompt. Other modes give you more control over the content.',
			},
			{
				displayName: 'Prompt',
				name: 'templatePrompt',
				type: 'string',
				typeOptions: { rows: 4 },
				displayOptions: { show: { operation: ['generateFromTemplate'], generationMode: ['ai'] } },
				default: '',
				required: true,
				placeholder: '7 productivity tips for remote workers',
				description: 'Describe the content for your carousel. The AI will generate texts that fit each template slot and create matching images. Be specific about the topic, tone, and target audience.',
			},
			{
				displayName: 'Image Model',
				name: 'templateImageModel',
				type: 'options',
				displayOptions: { show: { operation: ['generateFromTemplate'], generationMode: ['ai', 'slots-with-ai-images'] } },
				options: [
					{ name: 'FLUX.2 [pro]', value: 'flux-2-pro', description: 'Photorealistic — Black Forest Labs (newest)' },
					{ name: 'FLUX 1.1 [pro]', value: 'flux-1.1-pro', description: 'Fast and consistent — Black Forest Labs' },
					{ name: 'FLUX 1.1 Ultra', value: 'flux-1.1-ultra', description: '2K resolution — Black Forest Labs' },
					{ name: 'GPT Image 1', value: 'gpt-image-1', description: 'High quality — OpenAI' },
					{ name: 'GPT Image 1.5', value: 'gpt-image-1.5', description: 'State of the art — OpenAI' },
					{ name: 'GPT Image Mini', value: 'gpt-image-1-mini', description: 'Most affordable — OpenAI' },
					{ name: 'GPT Image 2', value: 'gpt-image-2', description: 'Next-gen OpenAI — perfect text, 4K, reasoning' },
					{ name: 'Ideogram V2', value: 'ideogram-v2', description: 'Text in images — legacy' },
					{ name: 'Ideogram V3', value: 'ideogram-v3', description: 'Perfect text rendering — 3 quality tiers' },
					{ name: 'Nano Banana', value: 'nano-banana', description: 'Basic — Google (cheapest)' },
					{ name: 'Nano Banana 2', value: 'nano-banana-2', description: 'Best value — Google Gemini 3.1 Flash' },
					{ name: 'Nano Banana Pro', value: 'nano-banana-pro', description: 'Premium quality — Google Gemini 3 Pro' },
					{ name: 'Recraft V3', value: 'recraft-v3', description: '#1 benchmark — vector art, logos, 70+ styles' },
					{ name: 'Recraft V4', value: 'recraft-v4', description: 'Next-gen — superior composition, image or vector' },
					{ name: 'Recraft V4 Pro', value: 'recraft-v4-pro', description: 'Premium — auto-style, production-ready for brands' },
				],
				default: 'nano-banana',
				description: 'AI model for image generation. Only used if the template has dynamic image slots. If the template only has text, this is ignored and no image credits are charged.',
			},
			{
				displayName: 'Content Slides',
				name: 'templateContentSlides',
				type: 'number',
				displayOptions: {
					show: {
						operation: ['generateFromTemplate'],
						generationMode: ['ai', 'slots-with-ai-images'],
					},
				},
				default: 0,
				description: 'How many content slides to generate. The template\'s "model slide" (marked in the editor) will be cloned this many times. Set to 0 to keep the template\'s original page count. Example: a template with 1 cover + 1 model slide + 1 CTA, with contentSlides=5, produces 7 pages total.',
				typeOptions: { minValue: 0, maxValue: 20 },
			},
			{
				displayName: 'Slots (Text Content)',
				name: 'templateSlots',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				displayOptions: { show: { operation: ['generateFromTemplate'], generationMode: ['slots-with-ai-images', 'slots-with-external-images', 'manual'] } },
				default: {},
				description: 'Fill in the dynamic text fields of the template. Each slot corresponds to a named element in the template editor (the element name you see when selecting it). You can find slot names in the Template Studio by clicking on dynamic elements.',
				options: [
					{
						name: 'slot',
						displayName: 'Slot',
						values: [
							{ displayName: 'Slot Name', name: 'name', type: 'string', default: '', placeholder: 'titulo', description: 'The name of the dynamic text element in the template (e.g. "titulo", "corpo", "texto"). Must match exactly.' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '', placeholder: 'Your text content here...', description: 'The text to insert into this slot. Will replace the placeholder text in the template.' },
							{ displayName: 'Page', name: 'page', type: 'options', options: [{ name: 'Cover (First Page)', value: 'cover' }, { name: 'Content (Middle Pages)', value: 'content' }, { name: 'CTA (Last Page)', value: 'cta' }], default: 'content', description: 'Which page this slot belongs to. For templates without a model slide, use "Cover" for all slots.' },
							{ displayName: 'Slide Index (For Content)', name: 'slideIndex', type: 'number', default: 0, description: 'For content pages only: which slide this slot belongs to (0 = first content slide, 1 = second, etc.)' },
						],
					},
				],
			},
			{
				displayName: 'Images (External URLs)',
				name: 'templateImages',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				displayOptions: { show: { operation: ['generateFromTemplate'], generationMode: ['slots-with-external-images', 'manual'] } },
				default: {},
				description: 'Provide image URLs to inject into the template\'s dynamic image slots. Each image is identified by its page index and slot name.',
				options: [
					{
						name: 'image',
						displayName: 'Image',
						values: [
							{ displayName: 'Key', name: 'key', type: 'string', default: '', placeholder: '0:background_image', description: 'Format: pageIndex:slotName — where pageIndex is the page number (0-based) and slotName is the dynamic image element name. Example: "1:hero_image" for the image named "hero_image" on page 2.' },
							{ displayName: 'Image URL', name: 'url', type: 'string', default: '', placeholder: 'https://example.com/my-image.jpg', description: 'Public URL of the image to inject. Must be accessible by the Postzee server.' },
						],
					},
				],
			},
			*/
		],
	};

	methods = {
		loadOptions: {
			async getCustomers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				try {
					const customers = await postzeeApiRequest.call(this, 'GET', '/customers');

					// If array is empty or undefined
					if (!customers || customers.length === 0) {
						return [
							{
								name: 'All Customers',
								value: '',
							},
						];
					}

					// If there are customers
					return [
						{
							name: 'All Customers',
							value: '',
						},
						...customers.map((customer: any) => ({
							name: customer.name,
							value: customer.id,
						})),
					];
				} catch (error) {
					// In case of error, return default option
					return [
						{
							name: 'All Customers',
							value: '',
						},
					];
				}
			},

			async getChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				try {
					const channels = await postzeeApiRequest.call(this, 'GET', '/channels');

					// If array is empty or undefined
					if (!channels || channels.length === 0) {
						return [
							{
								name: 'No Channels Connected. Please Connect a Channel in Postzee Dashboard First.',
								value: '',
							},
						];
					}

					return channels.map((channel: any) => {
						const customerInfo = channel.customer
							? ` (${channel.customer.name})`
							: '';

						return {
							name: `${channel.platform} - ${channel.name}${customerInfo}`,
							value: channel.id,
						};
					});
				} catch (error) {
					// In case of error, return default option
					return [
						{
							name: 'Error Loading Channels. Please Check Your API Key.',
							value: '',
						},
					];
				}
			},

			/* FEATURE FLAG: Templates disabled for this release
			async getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				try {
					const result = await postzeeApiRequest.call(this, 'GET', '/templates');
					const templates = Array.isArray(result) ? result : result?.results || [];
					if (templates.length === 0) {
						return [{ name: 'No Templates Found. Create One in Postzee Template Studio.', value: '' }];
					}
					return templates.map((tmpl: any) => ({
						name: `${tmpl.name} (${tmpl.type === 'carousel' ? tmpl.totalPages + ' pages' : 'single'})`,
						value: tmpl.id,
					}));
				} catch (error) {
					return [{ name: 'Error Loading Templates', value: '' }];
				}
			},
			*/

			async getChannelsByPlatform(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const platform = this.getNodeParameter('platform') as string;

				if (!platform) {
					return [];
				}

				try {
					const channels = await postzeeApiRequest.call(this, 'GET', '/channels');

					// Filter channels by selected platform
					const platformChannels = channels.filter((ch: any) => {
						return ch.platform === platform;
					});

					// If no channels found for this platform, return empty array
					// n8n will show its default "No items found" message
					if (!platformChannels || platformChannels.length === 0) {
						return [];
					}

					return platformChannels.map((channel: any) => {
						const customerInfo = channel.customer
							? ` (${channel.customer.name})`
							: '';

						return {
							name: `${channel.platform} - ${channel.name}${customerInfo}`,
							value: channel.id,
						};
					});
				} catch (error) {
					// Return empty array on error - n8n will handle the error display
					return [];
				}
			},

		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const length = items.length;
		let responseData: any = undefined;

		for (let i = 0; i < length; i++) {
			try {
				responseData = undefined;
				const operation = this.getNodeParameter('operation', i);

				if (operation === 'createPost') {
					// Get basic parameters
					const type = this.getNodeParameter('type', i) as string;
					const shortLink = this.getNodeParameter('shortLink', i) as boolean;
					const date = type === 'schedule'
						? (this.getNodeParameter('date', i) as string)
						: new Date().toISOString();

					// Get new root-level parameters
					const platform = this.getNodeParameter('platform', i) as string;
					const channelId = this.getNodeParameter('channel', i) as string;
					const group = this.getNodeParameter('group', i, '') as string;
					const tagsParam = this.getNodeParameter('tags', i, {}) as any;
					const contentItemsParam = this.getNodeParameter('contentItems', i, {}) as any;

					// Process tags array
					const tags = tagsParam.tag
						? tagsParam.tag.map((tag: any) => ({
								value: tag.tagName,
								label: tag.tagName,
							}))
						: [];

					// Build platform-specific settings
					const settings: any = { __type: platform };

					// Instagram settings
					if (platform === 'instagram' || platform === 'instagram-standalone') {
						// Get post_type with multiple fallback layers
						let postType = this.getNodeParameter('instagramPostType', i, 'post') as string;

						// Ensure post_type is never null/undefined/empty
						if (!postType || postType === '' || postType === null || postType === undefined) {
							postType = 'post';
						}

						// Validate it's a valid value (only 'post' or 'story')
						if (postType !== 'post' && postType !== 'story') {
							postType = 'post';
						}

						settings.post_type = postType;

						const collaborators = this.getNodeParameter('instagramCollaborators', i, {}) as any;
						settings.collaborators = Array.isArray(collaborators.collaborator)
							? collaborators.collaborator
							: [];

						// Trial Reel: only sent when enabled (a real boolean, never a string).
						if (this.getNodeParameter('instagramTrialReel', i, false) === true) {
							settings.trial_reel = true;
							settings.trial_graduation = this.getNodeParameter('instagramTrialGraduation', i, 'SS_PERFORMANCE') as string;
							settings.trial_fallback = this.getNodeParameter('instagramTrialFallback', i, 'fail') as string;
						}
					}

					// LinkedIn settings
					else if (platform === 'linkedin' || platform === 'linkedin-page') {
						const carousel = this.getNodeParameter('linkedinCarousel', i, false);
						if (carousel) {
							settings.post_as_images_carousel = carousel;
						}
					}

					// X (Twitter) settings
					else if (platform === 'x') {
						const community = this.getNodeParameter('xCommunity', i, '');
						if (community) {
							settings.community = community;
						}
					}

					// Facebook settings
					else if (platform === 'facebook') {
						const url = this.getNodeParameter('facebookUrl', i, '');
						if (url) {
							settings.url = url;
						}
					}

					// YouTube settings
					else if (platform === 'youtube') {
						settings.title = this.getNodeParameter('youtubeTitle', i, '');
						settings.type = this.getNodeParameter('youtubePrivacy', i, 'public');
						const youtubeTags = this.getNodeParameter('youtubeTags', i, {}) as any;
						settings.tags = youtubeTags.tag
							? youtubeTags.tag.map((tag: any) => ({
									value: tag.value,
									label: tag.value,
								}))
							: [];
					}

					// TikTok settings
					else if (platform === 'tiktok') {
						const title = this.getNodeParameter('tiktokTitle', i, '');
						if (title) {
							settings.title = title;
						}
						settings.privacy_level = this.getNodeParameter('tiktokPrivacy', i, 'PUBLIC_TO_EVERYONE');
						settings.duet = this.getNodeParameter('tiktokDuet', i, true);
						settings.stitch = this.getNodeParameter('tiktokStitch', i, true);
						settings.comment = this.getNodeParameter('tiktokComment', i, true);
						settings.autoAddMusic = 'no';
						settings.brand_content_toggle = false;
						settings.brand_organic_toggle = false;
						settings.content_posting_method = 'DIRECT_POST';
					}

					// Medium settings
					else if (platform === 'medium') {
						settings.title = this.getNodeParameter('mediumTitle', i, '');
						settings.subtitle = this.getNodeParameter('mediumSubtitle', i, '');
						const mediumTags = this.getNodeParameter('mediumTags', i, {}) as any;
						settings.tags = mediumTags.tag
							? mediumTags.tag.map((tag: any) => ({
									value: tag.value,
									label: tag.value,
								}))
							: [];
					}

					// Pinterest settings
					else if (platform === 'pinterest') {
						settings.board = this.getNodeParameter('pinterestBoard', i, '');
						const title = this.getNodeParameter('pinterestTitle', i, '');
						if (title) {
							settings.title = title;
						}
						const link = this.getNodeParameter('pinterestLink', i, '');
						if (link) {
							settings.link = link;
						}
					}

					// Process content items
					const value = contentItemsParam.contentItem
						? contentItemsParam.contentItem.map((item: any) => ({
								content: item.content,
								id: item.id || '',
								image: item.image?.imageItem
									? item.image.imageItem.map((img: any) => ({
											id: img.id,
											path: img.path,
										}))
									: [],
							}))
						: [];

					// Build request body with single post in array
					const body = {
						type,
						shortLink,
						date,
						tags,
						posts: [{
							channel: {
								id: channelId,
							},
							value,
							group: group || '',
							settings,
						}],
					};

					responseData = await postzeeApiRequest.call(this, 'POST', '/posts', body);
				}

				if (operation === 'getPosts') {
					const startDate = this.getNodeParameter('startDate', i) as string;
					const endDate = this.getNodeParameter('endDate', i) as string;
					const customer = this.getNodeParameter('customer', i) as string;

					const query = {
						startDate,
						endDate,
						...(customer && { customer }),
					};

					responseData = await postzeeApiRequest.call(this, 'GET', '/posts', {}, query);
				}

				if (operation === 'uploadFile') {
					const binaryPropertyName = this.getNodeParameter('binaryProperty', i) as any;
					const binaryData = this.helpers.assertBinaryData(i, binaryPropertyName);
					const dataBuffer = await this.helpers.getBinaryDataBuffer(i, binaryPropertyName);
					const mimeType = binaryData.mimeType || 'application/octet-stream';

					if (!dataBuffer || !binaryData) {
						throw new NodeOperationError(
							this.getNode(),
							`Item is not of type "binary" or does not contain the expected properties: data, mimeType, fileName`,
							{ itemIndex: i },
						);
					}

					const blob = new Blob([dataBuffer], {
						type: mimeType,
					});

					const formData = new FormData();
					formData.append('file', blob, binaryData.fileName);
					responseData = await postzeeApiRequest.call(this, 'POST', '/upload', formData);
				}

				if (operation === 'getIntegrations') {
					responseData = await postzeeApiRequest.call(this, 'GET', '/channels');
				}

				if (operation === 'getTrialResults') {
					const postId = encodeURIComponent(this.getNodeParameter('postId', i) as string);
					responseData = await postzeeApiRequest.call(this, 'GET', `/posts/${postId}/trial-results`);
				}

				if (operation === 'deletePost') {
					const postId = this.getNodeParameter('postId', i) as string;
					responseData = await postzeeApiRequest.call(this, 'DELETE', `/posts/${postId}`);
				}

				/* FEATURE FLAG: Templates disabled for this release
				if (operation === 'generateFromTemplate') {
					const templateSource = this.getNodeParameter('templateSource', i) as string;
					const templateId = templateSource === 'select'
						? (this.getNodeParameter('templateSelect', i) as string)
						: (this.getNodeParameter('templateId', i) as string);

					const generationMode = this.getNodeParameter('generationMode', i) as string;
					const contentSlides = this.getNodeParameter('templateContentSlides', i, 0) as number;

					const body: any = {
						templateId,
						mode: generationMode,
						...(contentSlides > 0 && { contentSlides }),
					};

					// AI mode: prompt + model
					if (generationMode === 'ai') {
						body.prompt = this.getNodeParameter('templatePrompt', i) as string;
						body.imageModel = this.getNodeParameter('templateImageModel', i) as string;
					}

					// Modes that use AI images
					if (generationMode === 'slots-with-ai-images') {
						body.imageModel = this.getNodeParameter('templateImageModel', i) as string;
					}

					// Modes that use slots
					if (generationMode !== 'ai') {
						const slotsParam = this.getNodeParameter('templateSlots', i, {}) as any;
						const slotItems = slotsParam.slot || [];

						const slots: any = { cover: {}, slides: [], cta: {} };
						const slideMap: Record<number, Record<string, string>> = {};
						let autoSlideIndex = 0;

						for (const item of slotItems) {
							if (item.page === 'cover') {
								slots.cover[item.name] = item.value;
							} else if (item.page === 'cta') {
								slots.cta[item.name] = item.value;
							} else {
								// Use explicit slideIndex if set, otherwise auto-increment
								const idx = typeof item.slideIndex === 'number' ? item.slideIndex : autoSlideIndex;
								if (!slideMap[idx]) {
									slideMap[idx] = {};
									autoSlideIndex = idx + 1;
								}
								slideMap[idx][item.name] = item.value;
							}
						}

						// Convert slideMap to array ordered by index
						const maxIndex = Object.keys(slideMap).length > 0
							? Math.max(...Object.keys(slideMap).map(Number))
							: -1;
						for (let j = 0; j <= maxIndex; j++) {
							slots.slides.push(slideMap[j] || {});
						}

						body.slots = slots;
					}

					// Modes that use external images
					if (generationMode === 'slots-with-external-images' || generationMode === 'manual') {
						const imagesParam = this.getNodeParameter('templateImages', i, {}) as any;
						const imageItems = imagesParam.image || [];
						const images: Record<string, string> = {};
						for (const item of imageItems) {
							if (item.key && item.url) {
								images[item.key] = item.url;
							}
						}
						if (Object.keys(images).length > 0) {
							body.images = images;
						}
					}

					responseData = await postzeeApiRequest.call(this, 'POST', '/templates/generate', body);
				}
				*/

				if (operation === 'generateMedia') {
					const model = this.getNodeParameter('mediaModel', i) as string;
					const prompt = this.getNodeParameter('mediaPrompt', i) as string;
					const quantity = this.getNodeParameter('mediaQuantity', i, 1) as number;
					const aspectRatio = this.getNodeParameter('mediaAspectRatio', i, '1:1') as string;

					// Extract reference images if provided
					const refImagesData = this.getNodeParameter('mediaReferenceImages', i, {}) as {
						images?: Array<{ url: string }>;
					};
					const imageUrls = (refImagesData.images || [])
						.map((img) => img.url)
						.filter((url) => url && url.length > 0);

					// Collect model-specific parameters
					const modelParams: Record<string, unknown> = {};

					if (model === 'ideogram-v3') {
						modelParams.rendering_speed = this.getNodeParameter('mediaRenderingSpeed', i, 'TURBO') as string;
						const style = this.getNodeParameter('mediaIdeogramStyle', i, 'AUTO') as string;
						if (style !== 'AUTO') modelParams.style = style;
						const negPrompt = this.getNodeParameter('mediaNegativePrompt', i, '') as string;
						if (negPrompt) modelParams.negative_prompt = negPrompt;
						modelParams.expand_prompt = this.getNodeParameter('mediaExpandPrompt', i, true) as boolean;
					}

					if (model === 'recraft-v3') {
						modelParams.style = this.getNodeParameter('mediaRecraftStyle', i, 'realistic_image') as string;
					}

					if (model === 'recraft-v4' || model === 'recraft-v4-pro') {
						modelParams.outputFormat = this.getNodeParameter('mediaRecraftV4OutputFormat', i, 'image') as string;
						if (model === 'recraft-v4') {
							modelParams.style = this.getNodeParameter('mediaRecraftV4Style', i, 'realistic_image') as string;
						}
					}

					if (model === 'gpt-image-2') {
						modelParams.quality = this.getNodeParameter('mediaGptImage2Quality', i, 'high') as string;
					}

					if (model === 'flux-1.1-pro' || model === 'flux-1.1-ultra') {
						const enhance = this.getNodeParameter('mediaEnhancePrompt', i, false) as boolean;
						if (enhance) modelParams.enhance_prompt = true;
					}

					if (model === 'flux-1.1-ultra') {
						const raw = this.getNodeParameter('mediaRawMode', i, false) as boolean;
						if (raw) modelParams.raw = true;
					}

					const body: Record<string, unknown> = { model, prompt, quantity, aspectRatio };
					if (imageUrls.length > 0) {
						body.imageUrls = imageUrls;
					}
					if (Object.keys(modelParams).length > 0) {
						body.modelParams = modelParams;
					}

					responseData = await postzeeApiRequest.call(this, 'POST', '/generate-media', body);
				}

				if (operation === 'generateVideo') {
					const model = this.getNodeParameter('videoModel', i) as string;
					const prompt = this.getNodeParameter('videoPrompt', i) as string;
					const duration = this.getNodeParameter('videoDuration', i, 5) as number;
					const aspectRatio = this.getNodeParameter('videoAspectRatio', i, '16:9') as string;

					const body: Record<string, unknown> = { model, prompt, duration, aspectRatio };

					// Conditional params
					try { const resolution = this.getNodeParameter('videoResolution', i) as string; if (resolution) body.resolution = resolution; } catch {}
					try { const audio = this.getNodeParameter('videoGenerateAudio', i) as boolean; if (audio) body.generateAudio = true; } catch {}
					try { const neg = this.getNodeParameter('videoNegativePrompt', i, '') as string; if (neg) body.negativePrompt = neg; } catch {}
					try { const imgUrl = this.getNodeParameter('videoImageUrl', i, '') as string; if (imgUrl) body.imageUrl = imgUrl; } catch {}

					responseData = await postzeeApiRequest.call(this, 'POST', '/generate-video-ai', body);
				}

				if (operation === 'generateHeygenVideo') {
					const body: Record<string, unknown> = {
						script: this.getNodeParameter('heygenScript', i) as string,
						avatarId: this.getNodeParameter('heygenAvatarId', i) as string,
						voiceId: this.getNodeParameter('heygenVoiceId', i) as string,
						avatarType: this.getNodeParameter('heygenAvatarType', i, 'avatar') as string,
					};

					try { const speed = this.getNodeParameter('heygenSpeed', i, 1.0) as number; if (speed !== 1.0) body.voiceSpeed = speed; } catch {}
					try { const pitch = this.getNodeParameter('heygenPitch', i, 0) as number; if (pitch !== 0) body.voicePitch = pitch; } catch {}
					try { const emotion = this.getNodeParameter('heygenEmotion', i, 'neutral') as string; if (emotion !== 'neutral') body.voiceEmotion = emotion; } catch {}
					try { const bg = this.getNodeParameter('heygenBackground', i, '') as string; if (bg) body.background = bg; } catch {}
					try { const ar = this.getNodeParameter('heygenAspectRatio', i, '16:9') as string; if (ar !== '16:9') body.aspectRatio = ar; } catch {}
					try { const captions = this.getNodeParameter('heygenCaptions', i, false) as boolean; if (captions) body.captions = true; } catch {}

					responseData = await postzeeApiRequest.call(this, 'POST', '/generate-heygen-video', body);
				}

				if (operation === 'jobStatus') {
					const jobId = this.getNodeParameter('jobId', i) as string;
					responseData = await postzeeApiRequest.call(this, 'GET', `/jobs/${jobId}/status`);
				}

				const executionData = this.helpers.constructExecutionMetaData(
					this.helpers.returnJsonArray(responseData as IDataObject[]),
					{ itemData: { item: i } },
				);

				returnData.push(...executionData);
			} catch (error) {
				// Get operation for error details
				const operation = this.getNodeParameter('operation', i, '') as string;

				// Build detailed error object with payload for debugging
				const errorDetails: any = {
					error: true,
					message: error?.message || error?.description || String(error),
					timestamp: new Date().toISOString(),
					operation,
				};

				// Add request payload if it's createPost operation
				if (operation === 'createPost') {
					try {
						const platform = this.getNodeParameter('platform', i, '') as string;
						const channelId = this.getNodeParameter('channel', i, '') as string;
						const type = this.getNodeParameter('type', i, '') as string;

						errorDetails.requestDetails = {
							platform,
							channelId,
							type,
						};

						// Try to include the settings that were built
						try {
							const tagsParam = this.getNodeParameter('tags', i, {}) as any;
							const contentItemsParam = this.getNodeParameter('contentItems', i, {}) as any;
							const tags = tagsParam.tag ? tagsParam.tag.map((tag: any) => ({ value: tag.tagName, label: tag.tagName })) : [];
							const settings: any = { __type: platform };

							// Rebuild Instagram settings for error details
							if (platform === 'instagram' || platform === 'instagram-standalone') {
								let postType = this.getNodeParameter('instagramPostType', i, 'post') as string;
								if (!postType || postType === '' || postType === null || postType === undefined) {
									postType = 'post';
								}
								if (postType !== 'post' && postType !== 'story') {
									postType = 'post';
								}
								settings.post_type = postType;

								const collaborators = this.getNodeParameter('instagramCollaborators', i, {}) as any;
								settings.collaborators = Array.isArray(collaborators.collaborator) ? collaborators.collaborator : [];
							}

							const value = contentItemsParam.contentItem
								? contentItemsParam.contentItem.map((item: any) => ({
										content: item.content,
										id: item.id || '',
										image: item.image?.imageItem ? item.image.imageItem.map((img: any) => ({ id: img.id, path: img.path })) : [],
									}))
								: [];

							errorDetails.bodyAttempted = {
								type,
								shortLink: this.getNodeParameter('shortLink', i, false),
								date: type === 'schedule' ? this.getNodeParameter('date', i, '') : new Date().toISOString(),
								tags,
								posts: [{
									channel: { id: channelId },
									value,
									group: this.getNodeParameter('group', i, ''),
									settings,
								}],
							};
						} catch (e) {
							errorDetails.bodyReconstructionError = 'Failed to reconstruct body: ' + String(e);
						}
					} catch (e) {
						// Ignore errors getting request details
					}
				}

				// Add API response details if available
				if (error?.response?.data) {
					errorDetails.apiResponse = error.response.data;
				}

				if (error?.response?.status) {
					errorDetails.statusCode = error.response.status;
				}

				// Add stack trace for debugging (truncated)
				if (error?.stack) {
					errorDetails.stackTrace = error.stack.split('\n').slice(0, 5).join('\n');
				}

				if (this.continueOnFail()) {
					// Continue processing other items, add detailed error info to results
					const executionErrorData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray(errorDetails),
						{ itemData: { item: i } },
					);
					returnData.push(...executionErrorData);
					continue;
				}
				// If continueOnFail is false, throw the error to stop execution
				throw error;
			}
		}

		return [returnData];
	}
}
