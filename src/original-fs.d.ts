// Electron's unpatched copy of Node's fs module.
declare module 'original-fs' {
	import * as fs from 'fs';
	export = fs;
}
