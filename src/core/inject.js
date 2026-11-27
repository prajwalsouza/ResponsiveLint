// Entry for the injected build: the command line adds this to each page it checks.
import * as core from './index.js';
import {discoverCandidates, layoutSignature} from '../explore/page.js';
import {createBar} from './bar.js';
globalThis.__ResponsiveLint = {...core, discoverCandidates, layoutSignature, createBar};
