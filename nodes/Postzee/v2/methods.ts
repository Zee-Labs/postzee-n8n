import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchItems,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';

import { PLATFORMS } from '../shared/posts';
import { postzeeApiRequest } from '../shared/transport';

/** Reads a list from the shapes the Postzee API uses (array, `items` or `results`). */
export function asArray(value: unknown): IDataObject[] {
	if (Array.isArray(value)) return value as IDataObject[];
	const obj = value as IDataObject | undefined;
	if (obj && Array.isArray(obj.items)) return obj.items as IDataObject[];
	if (obj && Array.isArray(obj.results)) return obj.results as IDataObject[];
	return [];
}

const PLATFORM_NAMES = new Map(PLATFORMS.map((platform) => [platform.value, platform.name]));

/** Human name of a platform identifier ("linkedin-page" becomes "LinkedIn Page"). */
export function platformName(identifier: unknown): string {
	const value = String(identifier ?? '');
	return PLATFORM_NAMES.get(value) ?? value;
}

function matches(filter: string | undefined, ...texts: unknown[]): boolean {
	const wanted = (filter ?? '').trim().toLowerCase();
	if (!wanted) return true;
	return texts.some((text) => typeof text === 'string' && text.toLowerCase().includes(wanted));
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/**
 * Channel entries for the channel pickers: "Name (Platform)", plus the
 * customer and a "disabled" flag. When a platform is given (Post > Create),
 * only its channels are listed and the platform is left out of the label.
 */
export function toChannelResults(
	channels: IDataObject[],
	filter?: string,
	platform?: string,
): INodeListSearchItems[] {
	return channels
		.filter((channel) => typeof channel.id === 'string' && channel.id)
		.filter((channel) => !platform || channel.platform === platform)
		.filter((channel) =>
			matches(
				filter,
				channel.name,
				channel.platform,
				platformName(channel.platform),
				(channel.customer as IDataObject | undefined)?.name,
			),
		)
		.map((channel) => {
			const customer = (channel.customer as IDataObject | undefined)?.name;
			const details = [
				platform ? '' : platformName(channel.platform),
				typeof customer === 'string' ? customer : '',
				channel.disabled === true ? 'disabled' : '',
			].filter(Boolean);
			const name = String(channel.name ?? channel.id);
			return {
				name: details.length ? `${name} (${details.join(', ')})` : name,
				value: String(channel.id),
			};
		})
		.sort(byName);
}

export function toImageModelOptions(models: IDataObject[]): INodePropertyOptions[] {
	return models
		.filter((model) => typeof model.model === 'string' && model.model)
		.map((model) => ({
			name: String(model.displayName ?? model.model),
			value: String(model.model),
			description: model.supportsReferenceImages
				? 'Accepts reference images'
				: 'Text to image only',
		}))
		.sort(byName);
}

export function toVideoModelOptions(models: IDataObject[]): INodePropertyOptions[] {
	return models
		.filter((model) => typeof model.identifier === 'string' && model.identifier)
		.map((model) => ({
			name: String(model.title ?? model.identifier),
			value: String(model.identifier),
			description: typeof model.description === 'string' ? model.description : undefined,
		}))
		.sort(byName);
}

export function toHeygenAvatarResults(
	avatars: IDataObject[],
	filter?: string,
): INodeListSearchItems[] {
	return avatars
		.filter((avatar) => typeof avatar.avatar_id === 'string' && avatar.avatar_id)
		.filter((avatar) => matches(filter, avatar.name, avatar.avatar_id))
		.map((avatar) => ({
			name: `${String(avatar.name ?? avatar.avatar_id)} (${
				avatar.type === 'talking_photo' ? 'Photo Avatar' : 'Avatar'
			})`,
			value: String(avatar.avatar_id),
		}))
		.sort(byName);
}

export function toHeygenVoiceResults(
	voices: IDataObject[],
	filter?: string,
): INodeListSearchItems[] {
	return voices
		.filter((voice) => typeof voice.voice_id === 'string' && voice.voice_id)
		.filter((voice) => matches(filter, voice.name, voice.language, voice.gender))
		.map((voice) => ({
			name: [voice.name, voice.language, voice.gender, voice.source === 'private' ? 'own' : '']
				.filter((part) => typeof part === 'string' && part)
				.join(' - '),
			value: String(voice.voice_id),
		}))
		.sort(byName);
}

export function toAvatarResults(avatars: IDataObject[]): INodeListSearchItems[] {
	return avatars
		.filter((avatar) => typeof avatar.id === 'string' && avatar.id)
		.map((avatar) => {
			const status =
				typeof avatar.status === 'string' && avatar.status !== 'ready' ? avatar.status : '';
			const name = String(avatar.name ?? avatar.id);
			return { name: status ? `${name} (${status})` : name, value: String(avatar.id) };
		});
}

export const v2LoadOptions = {
	async getImageModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return toImageModelOptions(asArray(await postzeeApiRequest.call(this, 'GET', '/image-models')));
	},

	async getVideoModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return toVideoModelOptions(asArray(await postzeeApiRequest.call(this, 'GET', '/video-models')));
	},

	/** Image or video models, following the "For" parameter of Prompt > Enhance. */
	async getPromptModels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		const mediaType = this.getCurrentNodeParameter('mediaType') as string | undefined;
		const models =
			mediaType === 'video'
				? toVideoModelOptions(asArray(await postzeeApiRequest.call(this, 'GET', '/video-models')))
				: toImageModelOptions(asArray(await postzeeApiRequest.call(this, 'GET', '/image-models')));
		return [{ name: 'Any Model', value: '' }, ...models];
	},
};

export const v2ListSearch = {
	async searchChannels(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const channels = asArray(await postzeeApiRequest.call(this, 'GET', '/channels'));
		return { results: toChannelResults(channels, filter) };
	},

	/** Channels of the platform chosen in Post > Create. */
	async searchChannelsForPlatform(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const platform = this.getCurrentNodeParameter('platform') as string | undefined;
		const channels = asArray(await postzeeApiRequest.call(this, 'GET', '/channels'));
		return { results: toChannelResults(channels, filter, platform || undefined) };
	},

	/** The team's own AI avatars, searched by name on the server, one page at a time. */
	async searchAvatars(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		const qs: IDataObject = { scope: 'mine' };
		if (filter?.trim()) qs.q = filter.trim();
		if (paginationToken) qs.cursor = paginationToken;
		const page = (await postzeeApiRequest.call(this, 'GET', '/avatars', { qs })) as IDataObject;
		const next =
			typeof page?.nextCursor === 'string' && page.nextCursor ? page.nextCursor : undefined;
		return { results: toAvatarResults(asArray(page)), paginationToken: next };
	},

	async searchHeygenAvatars(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const avatars = asArray(await postzeeApiRequest.call(this, 'GET', '/heygen-avatars'));
		return { results: toHeygenAvatarResults(avatars, filter) };
	},

	async searchHeygenVoices(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const voices = asArray(await postzeeApiRequest.call(this, 'GET', '/heygen-voices'));
		return { results: toHeygenVoiceResults(voices, filter) };
	},
};
