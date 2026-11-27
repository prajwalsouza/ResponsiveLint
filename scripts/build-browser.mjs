// Builds the two browser files: the core injected by the command line, and the script-tag version.
import {build} from 'esbuild';
const common = {bundle: true, format: 'iife', target: 'es2020', legalComments: 'none'};
await build({...common, entryPoints: ['src/core/inject.js'], outfile: 'dist/core.iife.js'});
await build({...common, entryPoints: ['src/browser/entry.js'], outfile: 'dist/responsivelint.js'});
await build({...common, entryPoints: ['src/browser/entry.js'], outfile: 'dist/responsivelint.min.js', minify: true});
console.log('Built dist/core.iife.js, dist/responsivelint.js, dist/responsivelint.min.js');
