import {promises as fsPromises, renameSync, statSync} from 'fs';
import {join} from 'path';

/** Lists vault-relative paths of all links below `dir`, without following them. */
export async function findLinks(dir: string, rel = ''): Promise<string[]> {
	let entries;
	try {
		entries = await fsPromises.readdir(dir, {withFileTypes: true});
	} catch {
		return [];
	}
	const links: string[] = [];
	for (const entry of entries) {
		if (entry.name.startsWith('.')) continue;
		const childRel = rel ? `${rel}/${entry.name}` : entry.name;
		if (entry.isSymbolicLink()) {
			links.push(childRel);
		} else if (entry.isDirectory()) {
			links.push(...await findLinks(join(dir, entry.name), childRel));
		}
	}
	return links;
}

/**
 * Makes Obsidian pick up links it skipped: those missing from the vault whose
 * target is reachable but cannot be resolved by the native realpath.
 * Returns how many links were re-added.
 */
export async function relinkSkipped(
	basePath: string,
	isLoaded: (rel: string) => boolean,
	nativeRealpath: (path: string) => Promise<string>,
): Promise<number> {
	let count = 0;
	for (const rel of await findLinks(basePath)) {
		if (isLoaded(rel)) continue;
		const full = join(basePath, rel);
		try {
			await nativeRealpath(full);
			continue; // resolves natively, so Obsidian skipped it for another reason
		} catch {
			// expected for links into a virtual volume
		}
		try {
			statSync(full);
		} catch {
			continue; // target unreachable, for example the volume is locked
		}
		// Renaming the link away and back fires the file watcher, which makes
		// Obsidian load it the same way as a newly created link.
		const temp = `${full}.relink-tmp`;
		renameSync(full, temp);
		renameSync(temp, full);
		count++;
	}
	return count;
}
