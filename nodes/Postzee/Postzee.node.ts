import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeProperties,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { postzeeApiRequest } from './shared/transport';
import { executeV1, v1LoadOptions, v1Properties } from './v1/PostzeeV1';
import { executeV2, v2ListSearch, v2LoadOptions, v2Properties } from './v2/PostzeeV2';

/**
 * Shows parameters only on nodes of the given versions. A parameter that
 * already sets its own '@version' condition (for example one added in 2.1)
 * keeps it.
 */
function forVersion(properties: INodeProperties[], versions: number[]): INodeProperties[] {
	return properties.map((property) =>
		property.displayOptions?.show?.['@version']
			? property
			: {
					...property,
					displayOptions: {
						...property.displayOptions,
						show: { ...property.displayOptions?.show, '@version': versions },
					},
				},
	);
}

export class Postzee implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postzee',
		name: 'postzee',
		icon: { light: 'file:postzee.svg', dark: 'file:postzee.svg' },
		group: ['output'],
		version: [1, 2, 2.1],
		defaultVersion: 2.1,
		subtitle:
			'={{ $parameter["resource"] ? $parameter["operation"] + ": " + $parameter["resource"] : $parameter["operation"] }}',
		description:
			'Publish and schedule social media posts and generate AI images, videos and avatar videos with Postzee',
		defaults: {
			name: 'Postzee',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'postzeeApi',
				required: true,
			},
		],
		properties: [...forVersion(v1Properties, [1]), ...forVersion(v2Properties, [2, 2.1])],
	};

	methods = {
		listSearch: v2ListSearch,
		loadOptions: {
			...v1LoadOptions,
			...v2LoadOptions,

			async getCustomers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const response = await postzeeApiRequest.call(this, 'GET', '/customers');
				const customers = Array.isArray(response) ? (response as IDataObject[]) : [];
				return [
					{ name: 'All Customers', value: '' },
					...customers.map((customer) => ({
						name: String(customer.name),
						value: String(customer.id),
					})),
				];
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		if (this.getNode().typeVersion === 1) {
			return await executeV1.call(this);
		}
		return await executeV2.call(this);
	}
}
