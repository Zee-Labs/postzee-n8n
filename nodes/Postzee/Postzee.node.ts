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
		subtitle: '={{$parameter["operation"]}}',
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
						description: 'Schedule a post to Postzee',
						action: 'Schedule a post to postzee',
					},
					{
						name: 'Delete Post',
						value: 'deletePost',
						description: 'Delete a post by ID',
						action: 'Delete a post by id',
					},
					{
						name: 'Get Channels',
						value: 'getIntegrations',
						description: 'Get a list of connected channels',
						action: 'Get a list of connected channels',
					},
					{
						name: 'Get Posts',
						value: 'getPosts',
						description: 'Get a list of posts',
						action: 'Get a list of posts',
					},
					{
						name: 'Upload File',
						value: 'uploadFile',
						description: 'Upload a file to Postzee',
						action: 'Upload a file to postzee',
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
				description: 'Whether to use short links',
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
				displayName: 'Channel',
				name: 'channel',
				type: 'options',
				typeOptions: {
					loadOptionsMethod: 'getChannels',
				},
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
				},
				default: '',
				required: true,
				description: 'Select the social media channel where you want to post',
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
				description: 'Instagram: Type of post (Post or Story). Only applies if posting to Instagram.',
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
				description: 'Instagram: Collaborators to tag. Only applies if posting to Instagram.',
			},
			// LinkedIn Settings
			{
				displayName: 'LinkedIn: Post as Image Carousel',
				name: 'linkedinCarousel',
				type: 'boolean',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: false,
				description: 'LinkedIn: Whether to post multiple images as a carousel. Only applies if posting to LinkedIn.',
			},
			// X (Twitter) Settings
			{
				displayName: 'X: Community URL',
				name: 'xCommunity',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'https://x.com/i/communities/1493446837214187523',
				description: 'X (Twitter): Community URL to post to. Format: https://x.com/i/communities/{id}. Only applies if posting to X.',
			},
			// Facebook Settings
			{
				displayName: 'Facebook: Link URL',
				name: 'facebookUrl',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'https://example.com',
				description: 'Facebook: Optional URL to attach to the post. Only applies if posting to Facebook.',
			},
			// YouTube Settings
			{
				displayName: 'YouTube: Video Title',
				name: 'youtubeTitle',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'My amazing video',
				description: 'YouTube: Video title (required for YouTube, max 100 characters). Only applies if posting to YouTube.',
			},
			{
				displayName: 'YouTube: Privacy',
				name: 'youtubePrivacy',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['createPost'],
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
				description: 'YouTube: Video privacy setting. Only applies if posting to YouTube.',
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
				description: 'YouTube: Video tags. Only applies if posting to YouTube.',
			},
			// TikTok Settings
			{
				displayName: 'TikTok: Video Title',
				name: 'tiktokTitle',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'My TikTok video (max 90 chars)',
				description: 'TikTok: Video title (optional, max 90 characters). Only applies if posting to TikTok.',
			},
			{
				displayName: 'TikTok: Privacy Level',
				name: 'tiktokPrivacy',
				type: 'options',
				displayOptions: {
					show: {
						operation: ['createPost'],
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
				description: 'TikTok: Privacy level for the video. Only applies if posting to TikTok.',
			},
			{
				displayName: 'TikTok: Allow Duet',
				name: 'tiktokDuet',
				type: 'boolean',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: true,
				description: 'TikTok: Whether to allow duet. Only applies if posting to TikTok.',
			},
			{
				displayName: 'TikTok: Allow Stitch',
				name: 'tiktokStitch',
				type: 'boolean',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: true,
				description: 'TikTok: Whether to allow stitch. Only applies if posting to TikTok.',
			},
			{
				displayName: 'TikTok: Allow Comments',
				name: 'tiktokComment',
				type: 'boolean',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: true,
				description: 'TikTok: Whether to allow comments. Only applies if posting to TikTok.',
			},
			// Medium Settings
			{
				displayName: 'Medium: Title',
				name: 'mediumTitle',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'Article title',
				description: 'Medium: Article title (required for Medium). Only applies if posting to Medium.',
			},
			{
				displayName: 'Medium: Subtitle',
				name: 'mediumSubtitle',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'Article subtitle',
				description: 'Medium: Article subtitle (required for Medium). Only applies if posting to Medium.',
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
				description: 'Medium: Article tags (max 4). Only applies if posting to Medium.',
			},
			// Pinterest Settings
			{
				displayName: 'Pinterest: Board',
				name: 'pinterestBoard',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'Board name',
				description: 'Pinterest: Board name (required for Pinterest). Only applies if posting to Pinterest.',
			},
			{
				displayName: 'Pinterest: Pin Title',
				name: 'pinterestTitle',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'Pin title (max 100 chars)',
				description: 'Pinterest: Pin title (optional, max 100 characters). Only applies if posting to Pinterest.',
			},
			{
				displayName: 'Pinterest: Link',
				name: 'pinterestLink',
				type: 'string',
				displayOptions: {
					show: {
						operation: ['createPost'],
					},
					hide: {
						channel: [''],
					},
				},
				default: '',
				placeholder: 'https://example.com',
				description: 'Pinterest: Destination link for the pin. Only applies if posting to Pinterest.',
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
								description: 'Content ID (optional)',
							},
							{
								displayName: 'Images',
								name: 'image',
								placeholder: 'Add Image',
								type: 'fixedCollection',
								typeOptions: {
									multipleValues: true,
								},
								default: {},
								options: [
									{
										name: 'imageItem',
										displayName: 'Image',
										values: [
											{
												displayName: 'ID',
												name: 'id',
												type: 'string',
												default: '',
												required: true,
												description: 'Image ID',
											},
											{
												displayName: 'Path',
												name: 'path',
												type: 'string',
												default: '',
												required: true,
												description: 'Image path/URL',
											},
										],
									},
								],
								description: 'Images for this content item',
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
				displayName: 'Customer',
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
				description: 'Filter posts by customer. Leave as "All Customers" to show posts from all customers.',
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
								name: 'No channels connected. Please connect a channel in Postzee dashboard first.',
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
							name: 'Error loading channels. Please check your API key.',
							value: '',
						},
					];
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

					// Get channel information to determine platform
					const integrations = await postzeeApiRequest.call(this, 'GET', '/integrations');
					const selectedChannel = integrations.find((int: any) => int.id === channelId);
					const platform = selectedChannel?.providerIdentifier || '';

					// Build platform-specific settings
					const settings: any = { __type: platform };

					// Instagram settings
					if (platform === 'instagram' || platform === 'instagram-standalone') {
						settings.post_type = this.getNodeParameter('instagramPostType', i, 'post');
						const collaborators = this.getNodeParameter('instagramCollaborators', i, {}) as any;
						settings.collaborators = collaborators.collaborator || [];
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
				if (this.continueOnFail()) {
					// Continue processing other items, add error info to results
					const executionErrorData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray({ error: error?.description || error?.message || error }),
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
