import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeProperties,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import { postFields, postOperations } from './descriptions/PostDescription';
import {
	accountOperations,
	avatarFields,
	avatarOperations,
	channelFields,
	channelOperations,
	customerFields,
	customerOperations,
	imageFields,
	imageOperations,
	jobFields,
	jobOperations,
	mediaFields,
	mediaOperations,
	promptFields,
	promptOperations,
	videoFields,
	videoOperations,
} from './descriptions/OtherDescriptions';
import { postzeeApiRequest } from '../shared/transport';
import { executeOperation } from './actions';

/** Parameters of version 2 (resources and operations). */
export const v2Properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Account', value: 'account' },
			{ name: 'Avatar', value: 'avatar' },
			{ name: 'Channel', value: 'channel' },
			{ name: 'Customer', value: 'customer' },
			{ name: 'Image', value: 'image' },
			{ name: 'Job', value: 'job' },
			{ name: 'Media', value: 'media' },
			{ name: 'Post', value: 'post' },
			{ name: 'Prompt', value: 'prompt' },
			{ name: 'Video', value: 'video' },
		],
		default: 'post',
	},
	...accountOperations,
	...avatarOperations,
	...avatarFields,
	...channelOperations,
	...channelFields,
	...customerOperations,
	...customerFields,
	...imageOperations,
	...imageFields,
	...jobOperations,
	...jobFields,
	...mediaOperations,
	...mediaFields,
	...postOperations,
	...postFields,
	...promptOperations,
	...promptFields,
	...videoOperations,
	...videoFields,
];

function asArray(value: unknown): IDataObject[] {
	if (Array.isArray(value)) return value as IDataObject[];
	const obj = value as IDataObject | undefined;
	if (obj && Array.isArray(obj.items)) return obj.items as IDataObject[];
	if (obj && Array.isArray(obj.results)) return obj.results as IDataObject[];
	return [];
}

export const v2LoadOptions = {
	async getAllChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const channels = asArray(await postzeeApiRequest.call(this, 'GET', '/channels'));
		return channels.map((channel) => ({
			name: `${String(channel.name)} (${String(channel.platform)})${channel.disabled ? ' - disabled' : ''}`,
			value: String(channel.id),
		}));
	},

	async getChannelsForPlatform(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const platform = this.getCurrentNodeParameter('platform') as string | undefined;
		const channels = asArray(await postzeeApiRequest.call(this, 'GET', '/channels'));
		return channels
			.filter((channel) => !platform || channel.platform === platform)
			.map((channel) => {
				const customer = channel.customer as IDataObject | undefined;
				const suffix = [
					customer?.name ? String(customer.name) : '',
					channel.disabled ? 'disabled' : '',
				]
					.filter(Boolean)
					.join(', ');
				return {
					name: suffix ? `${String(channel.name)} (${suffix})` : String(channel.name),
					value: String(channel.id),
				};
			});
	},

	async getImageModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const models = asArray(await postzeeApiRequest.call(this, 'GET', '/image-models'));
		return models
			.filter((model) => typeof model.model === 'string')
			.map((model) => ({
				name: String(model.displayName ?? model.model),
				value: String(model.model),
				description: model.supportsReferenceImages
					? 'Accepts reference images'
					: 'Text to image only',
			}))
			.sort((a, b) => a.name.localeCompare(b.name));
	},

	async getVideoModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const models = asArray(await postzeeApiRequest.call(this, 'GET', '/video-models'));
		return models
			.filter((model) => typeof model.identifier === 'string')
			.map((model) => ({
				name: String(model.title ?? model.identifier),
				value: String(model.identifier),
				description: typeof model.description === 'string' ? model.description : undefined,
			}))
			.sort((a, b) => a.name.localeCompare(b.name));
	},

	async getHeygenAvatars(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const avatars = asArray(await postzeeApiRequest.call(this, 'GET', '/heygen-avatars'));
		return avatars.map((avatar) => ({
			name: `${String(avatar.name)} (${avatar.type === 'talking_photo' ? 'photo avatar' : 'avatar'})`,
			value: String(avatar.avatar_id),
		}));
	},

	async getHeygenVoices(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const voices = asArray(await postzeeApiRequest.call(this, 'GET', '/heygen-voices'));
		return voices.map((voice) => ({
			name: [voice.name, voice.language, voice.gender]
				.filter((part) => typeof part === 'string' && part)
				.join(' - '),
			value: String(voice.voice_id),
		}));
	},
};

export async function executeV2(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
	const items = this.getInputData();
	const returnData: INodeExecutionData[] = [];

	for (let i = 0; i < items.length; i++) {
		const resource = this.getNodeParameter('resource', i) as string;
		const operation = this.getNodeParameter('operation', i) as string;
		try {
			const results = await executeOperation.call(this, resource, operation, i);
			for (const json of results) {
				returnData.push({ json, pairedItem: { item: i } });
			}
		} catch (error) {
			if (this.continueOnFail()) {
				returnData.push({
					json: { error: (error as Error).message, resource, operation },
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
