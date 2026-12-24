import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {createJiti} from 'jiti';

const jiti = createJiti(import.meta.url);
const {installRealpathFallback} = await jiti.import('../src/realpath-fallback.ts');
const {findLinks, relinkSkipped} = await jiti.import('../src/rescan.ts');

function makeVault() {
	const base = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-'));
	const target = fs.mkdtempSync(path.join(os.tmpdir(), 'target-'));
	fs.mkdirSync(path.join(base, 'sub'));
	fs.mkdirSync(path.join(base, '.obsidian'));
	fs.symlinkSync(target, path.join(base, 'mounted'));
	fs.symlinkSync(target, path.join(base, 'sub', 'normal'));
	fs.symlinkSync(target, path.join(base, '.obsidian', 'hidden'));
	fs.symlinkSync(path.join(target, 'missing'), path.join(base, 'locked'));
	return {base, target};
}

// Stands in for the native realpath failing on a virtual volume.
const nativeRealpath = async p => {
	if (p.endsWith('mounted') || p.endsWith('locked')) throw new Error('UNKNOWN');
	return fs.promises.realpath(p);
};

test('fallback is used only when the original realpath fails, and can be removed', async () => {
	const original = async p => {
		if (p === 'bad') throw new Error('UNKNOWN');
		return `native:${p}`;
	};
	const owner = {realpath: original};
	const restore = installRealpathFallback([owner, owner, undefined], p => `fallback:${p}`);

	assert.equal(await owner.realpath('good'), 'native:good');
	assert.equal(await owner.realpath('bad'), 'fallback:bad');

	restore();
	assert.equal(owner.realpath, original);
});

test('findLinks lists links without following them and skips hidden folders', async () => {
	const {base, target} = makeVault();
	fs.mkdirSync(path.join(target, 'inner'));
	fs.symlinkSync(base, path.join(target, 'inner', 'loop'));

	assert.deepEqual((await findLinks(base)).sort(), ['locked', 'mounted', 'sub/normal']);
});

test('relinkSkipped re-adds only unloaded links that fail natively and are reachable', async () => {
	const {base, target} = makeVault();
	const events = [];
	const watcher = fs.watch(base, (type, name) => events.push(name));

	assert.equal(await relinkSkipped(base, () => false, nativeRealpath), 1);
	await new Promise(resolve => setTimeout(resolve, 100));
	watcher.close();

	assert.ok(events.includes('mounted'), 'the file watcher sees the link again');
	assert.equal(fs.readlinkSync(path.join(base, 'mounted')), target);
	assert.deepEqual(fs.readdirSync(base).sort(), ['.obsidian', 'locked', 'mounted', 'sub']);
});

test('relinkSkipped leaves links alone once the vault has loaded them', async () => {
	const {base} = makeVault();
	assert.equal(await relinkSkipped(base, () => true, nativeRealpath), 0);
});
