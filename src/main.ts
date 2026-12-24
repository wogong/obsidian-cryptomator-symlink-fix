import {FileSystemAdapter, Notice, Plugin} from 'obsidian';
import * as fs from 'fs';
import * as originalFs from 'original-fs';
import {installRealpathFallback, RealpathOwner} from './realpath-fallback';
import {relinkSkipped} from './rescan';

export default class CryptomatorSymlinkFixPlugin extends Plugin {
	onload() {
		const adapter = this.app.vault.adapter;
		if (!(adapter instanceof FileSystemAdapter)) return;

		const native = fs.promises.realpath;
		const nativeRealpath = (path: string) => native(path);

		// Obsidian resolves links through one of these; patch them all.
		this.register(installRealpathFallback(
			[
				fs.promises as unknown as RealpathOwner,
				originalFs.promises as unknown as RealpathOwner,
				(adapter as unknown as {fsPromises?: RealpathOwner}).fsPromises,
			],
			(path, options) => fs.realpathSync(path, options as fs.EncodingOption),
		));

		const rescan = () => relinkSkipped(
			adapter.getBasePath(),
			rel => this.app.vault.getAbstractFileByPath(rel) !== null,
			nativeRealpath,
		);

		this.addCommand({
			id: 'rescan-linked-folders',
			name: 'Rescan linked folders',
			callback: () => {
				void rescan().then(count => new Notice(`Linked folders re-added: ${count}`));
			},
		});

		// Picks up links that were skipped before the fallback was installed.
		this.app.workspace.onLayoutReady(() => {
			void rescan();
		});
	}
}
