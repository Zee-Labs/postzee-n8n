import { randomBytes } from 'crypto';

/** File types the Postzee upload endpoint accepts (checked again by the API from the file bytes). */
export const ALLOWED_UPLOAD_TYPES: Readonly<
	Record<string, { kind: 'image' | 'video'; extensions: readonly string[] }>
> = {
	'image/jpeg': { kind: 'image', extensions: ['jpg', 'jpeg', 'jfif'] },
	'image/png': { kind: 'image', extensions: ['png'] },
	'image/webp': { kind: 'image', extensions: ['webp'] },
	'image/gif': { kind: 'image', extensions: ['gif'] },
	'video/mp4': { kind: 'video', extensions: ['mp4', 'm4v'] },
	'video/quicktime': { kind: 'video', extensions: ['mov'] },
	'video/webm': { kind: 'video', extensions: ['webm'] },
};

const MIME_ALIASES: Readonly<Record<string, string>> = {
	'image/jpg': 'image/jpeg',
	'image/pjpeg': 'image/jpeg',
	'image/x-png': 'image/png',
	'video/x-m4v': 'video/mp4',
};

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;

const GENERIC_MIMES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

/**
 * Works out the upload type from the binary's MIME type, falling back to the
 * file extension when n8n only knows "application/octet-stream". Returns
 * undefined when the file is not one Postzee accepts.
 */
export function resolveUploadType(
	mimeType: string | undefined,
	fileName: string | undefined,
): { mime: string; kind: 'image' | 'video' } | undefined {
	const normalized = (mimeType ?? '').toLowerCase().split(';')[0].trim();
	const canonical = MIME_ALIASES[normalized] ?? normalized;
	if (ALLOWED_UPLOAD_TYPES[canonical]) {
		return { mime: canonical, kind: ALLOWED_UPLOAD_TYPES[canonical].kind };
	}
	if (!GENERIC_MIMES.has(canonical)) return undefined;
	const extension = (fileName ?? '').toLowerCase().split('.').pop() ?? '';
	for (const [mime, spec] of Object.entries(ALLOWED_UPLOAD_TYPES)) {
		if (spec.extensions.includes(extension)) return { mime, kind: spec.kind };
	}
	return undefined;
}

/** Keeps a file name safe inside a multipart header. */
export function safeFileName(fileName: string | undefined, mime: string): string {
	const fallbackExtension = ALLOWED_UPLOAD_TYPES[mime]?.extensions[0] ?? 'bin';
	const cleaned = (fileName ?? '')
		.replace(/[\r\n"\\]/g, '')
		.replace(/[^\x20-\x7e]/g, '_')
		.trim();
	return cleaned || `upload.${fallbackExtension}`;
}

/**
 * Builds a multipart/form-data body with a single "file" field. Done by hand
 * so the node has no runtime dependency and works on every n8n version.
 */
export function buildMultipartBody(
	data: Buffer,
	fileName: string,
	mime: string,
	boundary: string = `----postzee${randomBytes(12).toString('hex')}`,
): { body: Buffer; contentType: string } {
	const head = Buffer.from(
		`--${boundary}\r\n` +
			`Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
			`Content-Type: ${mime}\r\n\r\n`,
		'utf8',
	);
	const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
	return {
		body: Buffer.concat([head, data, tail]),
		contentType: `multipart/form-data; boundary=${boundary}`,
	};
}
