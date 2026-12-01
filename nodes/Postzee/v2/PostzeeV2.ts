import type {
	IExecuteFunctions,
	INodeExecutionData,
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
import { executeOperation } from './actions';

export { v2ListSearch, v2LoadOptions } from './methods';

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
