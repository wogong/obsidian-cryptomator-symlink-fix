# Cryptomator Symlink Fix

An Obsidian community plugin that makes folders linked from a [Cryptomator](https://cryptomator.org) mount show up in your vault on Windows.

## The problem

A common way to keep part of a vault private while syncing the rest (with Dropbox, OneDrive and so on) is:

1. Unlock a Cryptomator vault and mount it somewhere outside the synced folder.
2. Link the mounted folder into the Obsidian vault:
   ```bat
   mklink /D "C:\path\to\vault\private" "D:\CryptomatorMount"
   ```

On Windows this does not work. The link opens fine in File Explorer, but the folder never appears in Obsidian, and nothing is reported in the developer console. A link to an ordinary folder made the same way works, and a junction (`mklink /J`) fails the same way.

## The cause

Obsidian resolves a link to its real path before loading it. On the virtual volume that Cryptomator mounts through WinFsp, the native path resolution fails:

```text
fs.realpathSync.native(link)  ->  UNKNOWN: unknown error, realpath '...'
fs.realpathSync(link)         ->  D:\CryptomatorMount
```

Reading the folder, listing it and watching it for changes all work. Only that one call fails, and Obsidian skips the folder when it does.

## What the plugin does

- When the native path resolution fails, it falls back to Node's built-in JavaScript implementation, which works on these volumes. Paths that resolve normally are not affected.
- After Obsidian has started, it looks for links that were skipped for this reason and makes Obsidian load them.
- It adds the command **Rescan linked folders**. Use it if you unlock Cryptomator after Obsidian is already running, instead of restarting.

There are no settings.

## Setup

1. In Cryptomator, open **Vault options → Mounting** and choose a fixed mount point outside your synced folder.
2. Unlock the vault.
3. Create the link inside your Obsidian vault with `mklink /D` as shown above. This needs an elevated command prompt, or Windows developer mode.
4. Install and enable this plugin, then restart Obsidian.

## Things to know

- **Keep the mount point outside the synced folder.** The link itself is safe to sync, but a mount point inside the synced folder may get its decrypted contents uploaded.
- **Do not write to the linked folder while Cryptomator is locked.** Depending on how the link was created, files could end up unencrypted in the synced vault.
- Obsidian's own [caveats about symbolic links](https://help.obsidian.md/symlinks) still apply.
- The plugin relies on how Obsidian resolves links internally, which is not part of the public API. An Obsidian update could break it; if the folder disappears again after an update, please open an issue.
- To re-add a skipped link, the plugin renames the link itself to `<name>.relink-tmp` and immediately back, so that Obsidian's file watcher notices it. The link target is never touched.
- It may also help with other tools that mount virtual volumes through WinFsp, but that has not been tested.
- Desktop only. On macOS and Linux the plugin does nothing, because path resolution does not fail there.
- This project is not affiliated with Cryptomator or Skymatic.

## Privacy

The plugin runs entirely inside Obsidian and makes no network requests.

**Direct filesystem access.** The plugin uses the Node.js `fs` module instead of the Obsidian vault API, and Obsidian flags this. It cannot be avoided: the fix is a change to how `fs` resolves paths, and the vault API does not list the links that Obsidian skipped. The `fs` calls it makes are limited to:

- `realpath`, to resolve a link to its target path
- `readdir` on folders inside the vault, to find links
- `stat` on a link, to check that its target is reachable
- `rename` on the link itself, away and immediately back

To find skipped links it lists the folders in your vault and checks which entries are links. It does not read note contents, and it does not read or modify anything inside the link targets. It stores nothing.

## Install (manual)

1. Download `main.js` and `manifest.json` from the [latest release](https://github.com/wogong/obsidian-cryptomator-symlink-fix/releases/latest).
2. Copy them to:
   ```text
   <Vault>/.obsidian/plugins/cryptomator-symlink-fix/
   ```
3. In Obsidian, go to **Settings → Community plugins**, then enable **Cryptomator Symlink Fix**.

## Development

```bash
npm install
npm run dev
```

- `npm run dev`: watch mode build via esbuild
- `npm run build`: type-check and production bundle
- `npm test`: check the fallback and the link rescan
- `npm run lint`: run ESLint

## Release

1. Update `manifest.json` version.
2. Update `versions.json` with `"<version>": "<minAppVersion>"`.
3. Push a tag matching the version exactly (no leading `v`). The release workflow builds the plugin and attaches `manifest.json` and `main.js`.

## Compatibility

- Plugin ID: `cryptomator-symlink-fix`
- Minimum Obsidian version: `1.0.0`
- Desktop only: `true`

## 中文说明

在 Windows 上，把 Cryptomator 解锁后的挂载目录用 `mklink /D`（或 `/J`）链接进 Obsidian 的 vault，文件夹不会显示，控制台也没有任何报错；同样的方式链接普通文件夹则正常。

原因是 Obsidian 加载链接前要解析其真实路径，而原生的路径解析在 Cryptomator（WinFsp）挂载的虚拟卷上会失败，Obsidian 于是直接跳过了这个文件夹。

本插件在原生解析失败时退回到 Node 自带的 JavaScript 实现，并在启动后把之前被跳过的链接重新加载进来。如果是先打开 Obsidian、后解锁 Cryptomator，执行命令 **Rescan linked folders** 即可，无需重启。

注意：挂载点要放在同步目录之外；Cryptomator 未解锁时不要往链接的文件夹里写内容。
