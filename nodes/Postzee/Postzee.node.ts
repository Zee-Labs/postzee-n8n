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
		subtitle: '={{$parameter["operation"] === "createPost" ? "Create Post" : $parameter["operation"] === "getPosts" ? "Get Posts" : $parameter["operation"] === "deletePost" ? "Delete Post" : $parameter["operation"] === "getIntegrations" ? "Get Channels" : $parameter["operation"] === "uploadFile" ? "Upload File" : "Postzee"}}',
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
						description: 'Schedule a post to social media',
						action: 'Create post',
					},
					{
						name: 'Delete Post',
						value: 'deletePost',
						description: 'Delete a post by ID',
						action: 'Delete post',
					},
					{
						name: 'Get Channels',
						value: 'getIntegrations',
						description: 'Get list of connected social media channels',
						action: 'Get channels',
					},
					{
						name: 'Get Posts',
						value: 'getPosts',
						description: 'Get list of posts',
						action: 'Get posts',
					},
					{
						name: 'Upload File',
						value: 'uploadFile',
						description: 'Upload a file to Postzee',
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
					{ name: 'Threads', value: 'threads' },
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
						operation: ['deletePost'],
					},
				},
				default: '',
				required: true,
				description: 'ID of the post to delete',
			},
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
					const integrations = await postzeeApiRequest.call(this, 'GET', '/integrations');

					// If array is empty or undefined
					if (!integrations || integrations.length === 0) {
						return [
							{
								name: 'No Channels Connected. Please Connect a Channel in Postzee Dashboard First.',
								value: '',
							},
						];
					}

					// Map integrations to options with customer info
					return integrations.map((integration: any) => {
						const customerInfo = integration.customer
							? ` (${integration.customer.name})`
							: '';

						return {
							name: `${integration.identifier} - ${integration.name}${customerInfo}`,
							value: integration.id,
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

			async getChannelsByPlatform(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const platform = this.getNodeParameter('platform') as string;

				if (!platform) {
					return [];
				}

				try {
					const integrations = await postzeeApiRequest.call(this, 'GET', '/integrations');

					// Filter channels by selected platform
					const platformChannels = integrations.filter((int: any) => {
						return int.identifier === platform;
					});

					// If no channels found for this platform, return empty array
					// n8n will show its default "No items found" message
					if (!platformChannels || platformChannels.length === 0) {
						return [];
					}

					// Return filtered channels
					return platformChannels.map((integration: any) => {
						const customerInfo = integration.customer
							? ` (${integration.customer.name})`
							: '';

						return {
							name: `${integration.identifier} - ${integration.name}${customerInfo}`,
							value: integration.id,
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
							integration: {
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
					responseData = await postzeeApiRequest.call(this, 'GET', '/integrations');
				}

				if (operation === 'deletePost') {
					const postId = this.getNodeParameter('postId', i) as string;
					responseData = await postzeeApiRequest.call(this, 'DELETE', `/posts/${postId}`);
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
									integration: { id: channelId },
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
