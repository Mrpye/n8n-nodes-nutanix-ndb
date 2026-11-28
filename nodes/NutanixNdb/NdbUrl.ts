import { NodeOperationError } from 'n8n-workflow';
import type { INode } from 'n8n-workflow';

export function getNdbOrigin(value: string, node: INode): string {
	let base: URL;
	try {
		base = new URL(value);
	} catch {
		throw new NodeOperationError(node, 'NDB URL must be a valid HTTP(S) server URL');
	}
	const basePath = base.pathname.replace(/\/+$/, '');
	if (!['https:', 'http:'].includes(base.protocol) || base.username || base.password || base.search || base.hash || !['', '/era/v0.9'].includes(basePath)) {
		throw new NodeOperationError(node, 'NDB URL must be an HTTP(S) server URL, optionally ending in /era/v0.9, without query parameters or credentials');
	}
	return base.origin;
}
