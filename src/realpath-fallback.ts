export type Realpath = (path: string, options?: unknown) => Promise<string>;

export interface RealpathOwner {
	realpath: Realpath;
}

/**
 * Wraps `realpath` on each owner so that a failure falls back to `fallback`.
 * Returns a function that restores the original implementations.
 */
export function installRealpathFallback(
	owners: Iterable<RealpathOwner | undefined>,
	fallback: (path: string, options?: unknown) => string,
): () => void {
	const restores: (() => void)[] = [];
	for (const owner of new Set(owners)) {
		if (!owner) continue;
		const original = owner.realpath;
		owner.realpath = async (path, options) => {
			try {
				return await original.call(owner, path, options);
			} catch {
				return fallback(path, options);
			}
		};
		restores.push(() => {
			owner.realpath = original;
		});
	}
	return () => restores.forEach(restore => restore());
}
