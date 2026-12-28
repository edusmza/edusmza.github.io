import { build } from 'esbuild';
const r = await build({ stdin: { contents: "import {TODAS} from './src/voz/frases.js'; console.log(JSON.stringify(TODAS))", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node' });
await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
