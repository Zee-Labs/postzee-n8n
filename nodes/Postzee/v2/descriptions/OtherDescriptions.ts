import type { INodeProperties } from 'n8n-workflow';
import { PLATFORMS } from '../../shared/posts';

const show = (resource: string, operation: string[], extra: Record<string, unknown[]> = {}) => ({
	show: { resource: [resource], operation, ...extra },
});

const ASPECT_RATIOS = [
	{ name: '1:1 (Square)', value: '1:1' },
	{ name: '2:3 (Portrait)', value: '2:3' },
	{ name: '3:2 (Landscape)', value: '3:2' },
	{ name: '3:4 (Portrait)', value: '3:4' },
	{ name: '4:3 (Landscape)', value: '4:3' },
	{ name: '4:5 (Portrait, Instagram Feed)', value: '4:5' },
	{ name: '5:4 (Landscape)', value: '5:4' },
	{ name: '9:16 (Vertical, Stories and Reels)', value: '9:16' },
	{ name: '9:21 (Ultra Tall)', value: '9:21' },
	{ name: '16:9 (Widescreen)', value: '16:9' },
	{ name: '21:9 (Ultra Wide)', value: '21:9' },
];

/**
 * "Simplify" switch, added in node version 2.1. Nodes saved with version 2
 * do not show it and keep returning the full answer.
 */
export function simplifyField(resource: string, operations: string[]): INodeProperties {
	return {
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		displayOptions: {
			show: {
				resource: [resource],
				operation: operations,
				'@version': [{ _cnd: { gte: 2.1 } }],
			},
		},
		description: 'Whether to return a simplified version of the response instead of the raw data',
	};
}

/** A picker with "From list" (searchable) and "By ID" modes. */
export function locator(
	displayName: string,
	name: string,
	searchListMethod: string,
	options: Partial<INodeProperties> & { idPlaceholder?: string; searchable?: boolean } = {},
): INodeProperties {
	const { idPlaceholder, searchable = true, ...rest } = options;
	return {
		displayName,
		name,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod, searchable },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: idPlaceholder ?? 'e.g. cm4abc123def456',
			},
		],
		...rest,
	};
}

const waitFields = (
	resource: string,
	operation: string,
	defaultMinutes: number,
): INodeProperties[] => [
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: true,
		displayOptions: show(resource, [operation]),
		description:
			'Whether to wait until the generation finishes and return the media. Otherwise the job ID is returned right away; check it later with Job > Get Status.',
	},
	{
		displayName: 'Max Wait (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 60 },
		default: defaultMinutes,
		displayOptions: show(resource, [operation], { waitForCompletion: [true] }),
		description:
			'How long to wait before returning the last known status. The job keeps running in Postzee and its credits are not refunded by stopping to wait.',
	},
];

// ── Channel ──────────────────────────────────────────────────────────────────

export const channelOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['channel'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get a connected channel',
				action: 'Get a channel',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of connected social channels',
				action: 'Get many channels',
			},
			{
				name: 'Get Next Free Slot',
				value: 'getFreeSlot',
				description: 'Get the next free time to post on a channel',
				action: 'Get the next free slot for a channel',
			},
		],
		default: 'getAll',
	},
];

export const channelFields: INodeProperties[] = [
	locator('Channel', 'channelId', 'searchChannels', {
		displayOptions: show('channel', ['get', 'getFreeSlot']),
		description: 'Connected social channel',
	}),
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: show('channel', ['getAll']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: show('channel', ['getAll'], { returnAll: [false] }),
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('channel', ['getAll']),
		options: [
			{
				displayName: 'Include Disabled',
				name: 'includeDisabled',
				type: 'boolean',
				default: true,
				description: 'Whether to include channels that are disabled in Postzee',
			},
			{
				displayName: 'Platform',
				name: 'platform',
				type: 'options',
				options: PLATFORMS.map((platform) => ({ name: platform.name, value: platform.value })),
				default: 'instagram',
				description: 'Only channels of this platform',
			},
		],
	},
];

// ── Customer ─────────────────────────────────────────────────────────────────

export const customerOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['customer'] } },
		options: [
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of customers that group your channels',
				action: 'Get many customers',
			},
		],
		default: 'getAll',
	},
];

export const customerFields: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: show('customer', ['getAll']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: show('customer', ['getAll'], { returnAll: [false] }),
		description: 'Max number of results to return',
	},
];

// ── Media ────────────────────────────────────────────────────────────────────

export const mediaOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['media'] } },
		options: [
			{
				name: 'Upload',
				value: 'upload',
				description: 'Upload an image or video to the Postzee media library',
				action: 'Upload a media file',
			},
		],
		default: 'upload',
	},
];

export const mediaFields: INodeProperties[] = [
	{
		displayName: 'Input Binary Field',
		name: 'binaryPropertyName',
		type: 'string',
		default: 'data',
		required: true,
		displayOptions: show('media', ['upload']),
		hint: 'The name of the input binary field containing the file to upload',
		description:
			'Accepted: JPG, PNG, WEBP and GIF images up to 25 MB, MP4, MOV and WEBM videos up to 500 MB. Only JPG, PNG, GIF and MP4 files can be attached to a post.',
	},
];

// ── Image ────────────────────────────────────────────────────────────────────

export const imageOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['image'] } },
		options: [
			{
				name: 'Generate',
				value: 'generate',
				description: 'Generate images with AI (uses credits)',
				action: 'Generate an image',
			},
		],
		default: 'generate',
	},
];

export const imageFields: INodeProperties[] = [
	{
		displayName:
			'Each image uses Postzee credits. Check the price of each model in Postzee before running this in a loop.',
		name: 'imageCreditsNotice',
		type: 'notice',
		default: '',
		displayOptions: show('image', ['generate']),
	},
	{
		displayName: 'Model Name or ID',
		name: 'model',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getImageModels' },
		default: 'nano-banana-2',
		required: true,
		displayOptions: show('image', ['generate']),
		description:
			'AI model. The list comes from Postzee, so new models show up automatically. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		placeholder: 'e.g. A cozy coffee shop at sunrise, warm light, 35mm photo',
		displayOptions: show('image', ['generate']),
		description: 'What the image should show. At least 5 characters.',
	},
	{
		displayName: 'Aspect Ratio',
		name: 'aspectRatio',
		type: 'options',
		options: ASPECT_RATIOS,
		default: '1:1',
		displayOptions: show('image', ['generate']),
		description: 'Models that do not offer the ratio return an error that lists the ones they do',
	},
	{
		displayName: 'Number of Images',
		name: 'quantity',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 4 },
		default: 1,
		displayOptions: show('image', ['generate']),
		description:
			'Each image is a separate generation, charged separately, and returned as its own item',
	},
	...waitFields('image', 'generate', 10),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('image', ['generate']),
		options: [
			{
				displayName: 'Avatar Angles',
				name: 'avatarReferenceKinds',
				type: 'multiOptions',
				options: [
					{ name: 'Back', value: 'back' },
					{ name: 'Face Close-Up', value: 'face-close' },
					{ name: 'Front', value: 'front' },
					{ name: 'Full Body', value: 'body-full' },
					{ name: 'Profile Left', value: 'profile-left' },
					{ name: 'Profile Right', value: 'profile-right' },
					{ name: 'Tattoo Detail', value: 'tattoo-detail' },
					{ name: 'Three-Quarter Left', value: 'three-quarter-left' },
					{ name: 'Three-Quarter Right', value: 'three-quarter-right' },
				],
				default: [],
				description:
					'Which avatar pictures to use as reference. Leave empty to let Postzee pick them from the prompt.',
			},
			{
				...locator('Avatar', 'avatarId', 'searchAvatars', {
					description: 'Keep the same character in every image: one of your Postzee AI avatars',
				}),
				required: false,
			},
			{
				displayName: 'Influencer (LoRA) ID',
				name: 'loraId',
				type: 'string',
				default: '',
				description:
					'Generate with a Postzee influencer identity. Overrides the model. Cannot be combined with an avatar.',
			},
			{
				displayName: 'Influencer Strength',
				name: 'loraScale',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 2, numberPrecision: 2 },
				default: 0.9,
				description: 'How strongly the influencer identity is applied (0 to 2)',
			},
			{
				displayName: 'Model Parameters (JSON)',
				name: 'modelParams',
				type: 'json',
				default: '{}',
				description:
					'Advanced parameters for the selected model, sent as they are (for example {"quality": "high"})',
			},
			{
				displayName: 'Negative Prompt',
				name: 'negativePrompt',
				type: 'string',
				default: '',
				description: 'What to keep out of the image (models that support it)',
			},
			{
				displayName: 'Quality',
				name: 'quality',
				type: 'options',
				options: [
					{ name: 'Low', value: 'low' },
					{ name: 'Medium', value: 'medium' },
					{ name: 'High', value: 'high' },
				],
				default: 'high',
				description: 'Quality tier for GPT Image models. Higher costs more credits.',
			},
			{
				displayName: 'Reference Image URLs',
				name: 'imageUrls',
				type: 'string',
				default: '',
				placeholder: 'e.g. https://example.com/logo.png, https://example.com/product.jpg',
				description:
					'Public image URLs the model uses as reference, separated by commas. The maximum depends on the model.',
			},
			{
				displayName: 'Rendering Speed',
				name: 'renderingSpeed',
				type: 'options',
				options: [
					{ name: 'Turbo', value: 'TURBO' },
					{ name: 'Balanced', value: 'BALANCED' },
					{ name: 'Quality', value: 'QUALITY' },
				],
				default: 'TURBO',
				description: 'Speed and quality tier for Ideogram. Higher costs more credits.',
			},
			{
				displayName: 'Seed',
				name: 'seed',
				type: 'number',
				default: 0,
				description: 'Fixed seed to repeat a result (models that support it)',
			},
			{
				displayName: 'Style',
				name: 'style',
				type: 'string',
				default: '',
				placeholder: 'e.g. realistic_image',
				description:
					'Style preset for Recraft and Ideogram models (for example realistic_image, digital_illustration, vector_illustration)',
			},
		],
	},
];

// ── Video ────────────────────────────────────────────────────────────────────

export const videoOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['video'] } },
		options: [
			{
				name: 'Generate',
				value: 'generate',
				description: 'Generate a video with AI from text or an image (uses credits)',
				action: 'Generate a video',
			},
			{
				name: 'Generate Avatar Video',
				value: 'generateAvatarVideo',
				description: "Make a talking avatar video with the team's HeyGen account",
				action: 'Generate an avatar video',
			},
		],
		default: 'generate',
	},
];

export const videoFields: INodeProperties[] = [
	{
		displayName:
			'Videos use many Postzee credits. Check the price of each model in Postzee before running this in a loop.',
		name: 'videoCreditsNotice',
		type: 'notice',
		default: '',
		displayOptions: show('video', ['generate']),
	},
	{
		displayName: 'Model Name or ID',
		name: 'model',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getVideoModels' },
		default: '',
		required: true,
		displayOptions: show('video', ['generate']),
		description:
			'AI video model. The list comes from Postzee, so new models show up automatically. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	},
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		placeholder: 'e.g. A slow drone shot over a misty forest at sunrise',
		displayOptions: show('video', ['generate']),
		description: 'What should happen in the video. At least 5 characters.',
	},
	{
		displayName: 'Duration (Seconds)',
		name: 'duration',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 25 },
		default: 5,
		displayOptions: show('video', ['generate']),
		description:
			'Length of the video. Each model accepts its own durations; an unsupported value returns an error listing the allowed ones.',
	},
	{
		displayName: 'Aspect Ratio',
		name: 'aspectRatio',
		type: 'options',
		options: ASPECT_RATIOS,
		default: '16:9',
		displayOptions: show('video', ['generate']),
	},
	...waitFields('video', 'generate', 20),
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('video', ['generate']),
		options: [
			{
				displayName: 'End Image URL',
				name: 'endImageUrl',
				type: 'string',
				default: '',
				description:
					'Last frame of the video (models with start and end frames; needs Start Image URL)',
			},
			{
				displayName: 'Generate Audio',
				name: 'generateAudio',
				type: 'boolean',
				default: false,
				description: 'Whether to add sound (models that support it; may cost more)',
			},
			{
				displayName: 'Negative Prompt',
				name: 'negativePrompt',
				type: 'string',
				default: '',
				description: 'What to keep out of the video (models that support it)',
			},
			{
				displayName: 'Resolution',
				name: 'resolution',
				type: 'options',
				options: [
					{ name: '1080p', value: '1080p' },
					{ name: '360p', value: '360p' },
					{ name: '480p', value: '480p' },
					{ name: '4K', value: '4k' },
					{ name: '540p', value: '540p' },
					{ name: '720p', value: '720p' },
					{ name: '768p', value: '768p' },
				],
				default: '720p',
				description: 'Models offer different resolutions; higher ones cost more',
			},
			{
				displayName: 'Seed',
				name: 'seed',
				type: 'number',
				typeOptions: { minValue: 0 },
				default: 0,
				description: 'Fixed seed to repeat a result (models that support it)',
			},
			{
				displayName: 'Start Image URL',
				name: 'imageUrl',
				type: 'string',
				default: '',
				description: 'Animate this image (image-to-video models)',
			},
		],
	},

	// ── HeyGen avatar video ──
	{
		displayName:
			'Uses the HeyGen account connected to your Postzee team (Settings > Integrations). HeyGen charges its own credits; no Postzee credits are used.',
		name: 'heygenNotice',
		type: 'notice',
		default: '',
		displayOptions: show('video', ['generateAvatarVideo']),
	},
	locator('Avatar', 'avatarId', 'searchHeygenAvatars', {
		displayOptions: show('video', ['generateAvatarVideo']),
		description:
			'HeyGen avatar look. The list shows whether each one is an avatar or a photo avatar.',
		idPlaceholder: 'e.g. Abigail_expressive_2024112501',
	}),
	{
		displayName: 'Avatar Type',
		name: 'avatarType',
		type: 'options',
		options: [
			{
				name: 'Detect Automatically',
				value: 'auto',
				description: 'Look up the type of the chosen avatar in HeyGen',
			},
			{ name: 'Avatar', value: 'avatar' },
			{ name: 'Photo Avatar (Talking Photo)', value: 'talking_photo' },
		],
		default: 'auto',
		displayOptions: show('video', ['generateAvatarVideo']),
		description: 'Must match the chosen avatar',
	},
	locator('Voice', 'voiceId', 'searchHeygenVoices', {
		displayOptions: show('video', ['generateAvatarVideo']),
		description: 'HeyGen voice. Search by name, language or gender.',
		idPlaceholder: 'e.g. 1bd001e7e50f421d891986aad5158bc8',
	}),
	{
		displayName: 'Script',
		name: 'script',
		type: 'string',
		typeOptions: { rows: 5 },
		default: '',
		required: true,
		displayOptions: show('video', ['generateAvatarVideo']),
		description: 'What the avatar says, 20 to 1500 characters',
	},
	...waitFields('video', 'generateAvatarVideo', 20),
	{
		displayName: 'Options',
		name: 'avatarVideoOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('video', ['generateAvatarVideo']),
		options: [
			{
				displayName: 'Aspect Ratio',
				name: 'aspectRatio',
				type: 'options',
				options: [
					{ name: '16:9 (Landscape)', value: '16:9' },
					{ name: '9:16 (Vertical)', value: '9:16' },
				],
				default: '16:9',
			},
			{
				displayName: 'Background Color',
				name: 'background',
				type: 'color',
				default: '#FFFFFF',
				description:
					'Solid background color. Leave the option out to keep the background of the avatar look.',
			},
			{
				displayName: 'Captions',
				name: 'captions',
				type: 'boolean',
				default: false,
				description: 'Whether to burn captions into the video',
			},
			{
				displayName: 'Voice Pitch',
				name: 'voicePitch',
				type: 'number',
				typeOptions: { minValue: -50, maxValue: 50 },
				default: 0,
				description: 'From -50 (lower) to 50 (higher)',
			},
			{
				displayName: 'Voice Speed',
				name: 'voiceSpeed',
				type: 'number',
				typeOptions: { minValue: 0.5, maxValue: 1.5, numberPrecision: 2 },
				default: 1,
				description: 'From 0.5 (slower) to 1.5 (faster)',
			},
		],
	},
];

// ── Job ──────────────────────────────────────────────────────────────────────

export const jobOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Get Status',
				value: 'get',
				description: 'Get the status of an AI generation and its media when finished',
				action: 'Get job status',
			},
			{
				name: 'Wait for Completion',
				value: 'wait',
				description: 'Wait until an AI generation finishes and return its media',
				action: 'Wait for a job',
			},
		],
		default: 'get',
	},
];

export const jobFields: INodeProperties[] = [
	{
		displayName: 'Job ID',
		name: 'jobId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: { resource: ['job'] } },
		description: 'The "jobId" returned by an image or video generation',
	},
	{
		displayName: 'Max Wait (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 60 },
		default: 20,
		displayOptions: show('job', ['wait']),
		description: 'How long to wait before returning the last known status',
	},
];

// ── Avatar ───────────────────────────────────────────────────────────────────

const toLabel = (value: string): string =>
	value
		.split('-')
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(' ');

/** Single-choice avatar attribute; the first value is the default. */
function avatarAttribute(displayName: string, name: string, values: string[]): INodeProperties {
	const options = values.map((value) => ({ name: toLabel(value), value }));
	const firstValue = values[0];
	return { displayName, name, type: 'options', options, default: firstValue };
}

export const avatarOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['avatar'] } },
		options: [
			{
				name: 'Create',
				value: 'create',
				description: 'Create a consistent AI character from a description (uses credits)',
				action: 'Create an avatar',
			},
			{
				name: 'Delete',
				value: 'delete',
				description: 'Delete an avatar',
				action: 'Delete an avatar',
			},
			{
				name: 'Estimate Cost',
				value: 'estimate',
				description: 'Get the credits an avatar would cost, without creating it',
				action: 'Estimate avatar cost',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get an avatar and its pictures',
				action: 'Get an avatar',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'Retrieve a list of your avatars or of the public catalog',
				action: 'Get many avatars',
			},
			{
				name: 'Rename',
				value: 'rename',
				description: 'Rename an avatar',
				action: 'Rename an avatar',
			},
		],
		default: 'getAll',
	},
];

const avatarStyleFields = (operations: string[]): INodeProperties[] => [
	{
		displayName: 'Style',
		name: 'renderStyle',
		type: 'options',
		options: [
			{ name: 'Realistic (Photo)', value: 'realistic' },
			{ name: 'Illustration', value: 'illustration' },
		],
		default: 'realistic',
		displayOptions: show('avatar', operations),
	},
	{
		displayName: 'Illustration Dimension',
		name: 'illustrationDimension',
		type: 'options',
		options: [
			{ name: '2D', value: 'd2' },
			{ name: '3D', value: 'd3' },
		],
		default: 'd2',
		displayOptions: show('avatar', operations, { renderStyle: ['illustration'] }),
	},
];

export const avatarFields: INodeProperties[] = [
	locator('Avatar', 'avatarId', 'searchAvatars', {
		displayOptions: show('avatar', ['get', 'delete', 'rename']),
		description: 'One of your Postzee AI avatars. Public catalog avatars can be read by ID.',
	}),
	simplifyField('avatar', ['get']),
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		default: '',
		required: true,
		displayOptions: show('avatar', ['create', 'rename']),
		description: 'Up to 80 characters',
	},
	...avatarStyleFields(['create', 'estimate']),
	{
		displayName:
			'Creating an avatar generates 6 or 7 pictures and uses credits. Run Estimate Cost first to see the price.',
		name: 'avatarCreditsNotice',
		type: 'notice',
		default: '',
		displayOptions: show('avatar', ['create']),
	},
	...waitFields('avatar', 'create', 10).map((field) =>
		field.name === 'waitForCompletion'
			? {
					...field,
					description:
						'Whether to wait until all pictures are ready. Otherwise the avatar is returned right away with status "generating"; check it later with Avatar > Get.',
				}
			: field,
	),
	{
		displayName: 'Look',
		name: 'look',
		type: 'collection',
		placeholder: 'Add Attribute',
		default: {},
		displayOptions: show('avatar', ['create']),
		options: [
			{
				displayName: 'Accessories',
				name: 'accessories',
				type: 'multiOptions',
				options: [
					{ name: 'Beanie', value: 'beanie' },
					{ name: 'Bracelet', value: 'bracelet' },
					{ name: 'Cap', value: 'cap' },
					{ name: 'Earrings', value: 'earrings' },
					{ name: 'Eyebrow Piercing', value: 'eyebrow-piercing' },
					{ name: 'Eyeglasses', value: 'eyeglasses' },
					{ name: 'Fedora', value: 'fedora' },
					{ name: 'Necklace', value: 'necklace' },
					{ name: 'Nose Piercing', value: 'nose-piercing' },
					{ name: 'Sunglasses', value: 'sunglasses' },
					{ name: 'Sunhat', value: 'sunhat' },
					{ name: 'Watch', value: 'watch' },
				],
				default: [],
			},
			avatarAttribute('Age Range', 'ageRange', [
				'18-24',
				'25-34',
				'35-44',
				'45-54',
				'55-64',
				'65+',
			]),
			{
				displayName: 'Aspect Ratio',
				name: 'aspectRatio',
				type: 'options',
				options: [
					{ name: '1:1', value: '1:1' },
					{ name: '3:4', value: '3:4' },
					{ name: '4:5', value: '4:5' },
					{ name: '9:16', value: '9:16' },
				],
				default: '4:5',
			},
			avatarAttribute('Body Type', 'bodyType', [
				'average',
				'athletic',
				'curvy',
				'muscular',
				'petite',
				'plus-size',
				'slim',
			]),
			{
				displayName: 'Description',
				name: 'userPrompt',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				description: 'Free description of the character, up to 500 characters',
			},
			avatarAttribute('Ethnicity', 'ethnicity', [
				'african',
				'asian',
				'european',
				'latino',
				'middle-eastern',
				'mixed',
			]),
			avatarAttribute('Expression', 'defaultExpression', [
				'smile',
				'big-smile',
				'calm',
				'confident',
				'fierce',
				'friendly',
				'neutral',
				'playful',
				'serious',
				'thoughtful',
			]),
			avatarAttribute('Eye Color', 'eyeColor', [
				'brown',
				'black',
				'blue',
				'gray',
				'green',
				'hazel',
			]),
			avatarAttribute('Facial Hair', 'facialHair', ['none', 'beard', 'goatee', 'mustache']),
			avatarAttribute('Gender', 'gender', ['female', 'male', 'non-binary']),
			avatarAttribute('Hair Color', 'hairColor', [
				'black',
				'blonde',
				'brown',
				'colored',
				'gray',
				'red',
				'white',
			]),
			avatarAttribute('Hair Length', 'hairLength', [
				'medium',
				'bald',
				'long',
				'short',
				'very-long',
				'very-short',
			]),
			avatarAttribute('Hair Style', 'hairStyle', [
				'straight',
				'braided',
				'coily',
				'curly',
				'tied',
				'wavy',
			]),
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				default: '',
				description:
					'Image model to use. Leave empty to let Postzee pick the best one for the style.',
			},
			avatarAttribute('Outfit', 'outfitStyle', [
				'casual',
				'beachwear',
				'business',
				'creative',
				'elegant',
				'fitness',
				'formal',
				'sporty',
				'streetwear',
				'swimwear',
				'traditional',
			]),
			{
				displayName: 'Reference Image URLs',
				name: 'referenceUrls',
				type: 'string',
				default: '',
				description:
					'Up to 8 public image URLs, separated by commas. Only use photos of people who agreed to it.',
			},
			{
				displayName: 'Reference Mode',
				name: 'referenceMode',
				type: 'options',
				options: [
					{ name: 'Person (Keep the Face)', value: 'person' },
					{ name: 'Style Only', value: 'style' },
				],
				default: 'person',
			},
			avatarAttribute('Skin Tone', 'skinTone', [
				'medium',
				'brown',
				'dark',
				'light',
				'tan',
				'very-dark',
				'very-light',
			]),
			{
				displayName: 'Tattoo Placement',
				name: 'tattooPlacement',
				type: 'multiOptions',
				options: [
					{ name: 'Arm Sleeve', value: 'arm-sleeve' },
					{ name: 'Back', value: 'back' },
					{ name: 'Calf', value: 'calf' },
					{ name: 'Chest', value: 'chest' },
					{ name: 'Forearm', value: 'forearm' },
					{ name: 'Hand', value: 'hand' },
					{ name: 'Neck', value: 'neck' },
					{ name: 'Ribs', value: 'ribs' },
					{ name: 'Shoulder', value: 'shoulder' },
					{ name: 'Thigh', value: 'thigh' },
				],
				default: [],
			},
			avatarAttribute('Tattoo Style', 'tattooStyle', [
				'fine-line',
				'blackwork',
				'geometric',
				'japanese',
				'lettering',
				'realistic',
				'traditional',
				'tribal',
				'watercolor',
			]),
		],
	},

	{
		displayName: 'Options',
		name: 'estimateOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('avatar', ['estimate']),
		options: [
			{
				displayName: 'Aspect Ratio',
				name: 'aspectRatio',
				type: 'options',
				options: [
					{ name: '1:1', value: '1:1' },
					{ name: '3:4', value: '3:4' },
					{ name: '4:5', value: '4:5' },
					{ name: '9:16', value: '9:16' },
				],
				default: '4:5',
			},
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				default: '',
				description: 'Leave empty to price the default model of the style',
			},
		],
	},

	{
		displayName: 'Scope',
		name: 'scope',
		type: 'options',
		options: [
			{ name: 'My Avatars', value: 'mine' },
			{ name: 'Public Catalog', value: 'public' },
		],
		default: 'mine',
		displayOptions: show('avatar', ['getAll']),
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: show('avatar', ['getAll']),
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: show('avatar', ['getAll'], { returnAll: [false] }),
		description: 'Max number of results to return',
	},
	simplifyField('avatar', ['getAll']),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('avatar', ['getAll']),
		options: [
			{
				displayName: 'Name Contains',
				name: 'q',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Style',
				name: 'renderStyle',
				type: 'options',
				options: [
					{ name: 'Realistic', value: 'realistic' },
					{ name: 'Illustration', value: 'illustration' },
				],
				default: 'realistic',
			},
			avatarAttribute('Gender', 'gender', ['female', 'male', 'non-binary']),
		],
	},
];

// ── Account ──────────────────────────────────────────────────────────────────

export const accountOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['account'] } },
		options: [
			{
				name: 'Get Credits',
				value: 'getCredits',
				description: 'Get the credit balance of the team',
				action: 'Get credits',
			},
		],
		default: 'getCredits',
	},
];

// ── Prompt ───────────────────────────────────────────────────────────────────

export const promptOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['prompt'] } },
		options: [
			{
				name: 'Enhance',
				value: 'enhance',
				description: 'Rewrite a short idea into a detailed image or video prompt',
				action: 'Enhance a prompt',
			},
		],
		default: 'enhance',
	},
];

export const promptFields: INodeProperties[] = [
	{
		displayName: 'Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		required: true,
		displayOptions: show('prompt', ['enhance']),
		description: 'Your idea, up to 2000 characters',
	},
	{
		displayName: 'For',
		name: 'mediaType',
		type: 'options',
		options: [
			{ name: 'Image', value: 'image' },
			{ name: 'Video', value: 'video' },
		],
		default: 'image',
		displayOptions: show('prompt', ['enhance']),
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: show('prompt', ['enhance']),
		options: [
			{
				displayName: 'Target Model Name or ID',
				name: 'model',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getPromptModels', loadOptionsDependsOn: ['mediaType'] },
				default: '',
				description:
					'Model the prompt is written for (tunes the wording). Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Style Preferences',
				name: 'stylePreferences',
				type: 'string',
				default: '',
				placeholder: 'e.g. cinematic, warm colors',
				description: 'Up to 500 characters',
			},
		],
	},
];
