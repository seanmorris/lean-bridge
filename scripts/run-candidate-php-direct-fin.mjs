/** @file Exercise both genuine author routes with the public PHP 8.3 Composer installation. */
import assert from "node:assert/strict";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {phpDirectFinInputs,phpDirectFinObserved,phpFinHosts,phpFinSettings,phpFinTrees,phpFinSources,repairedPhpFinSources} from "./lib/candidate-php-direct-fin.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {composerTools as tools,runComposerPair} from "./lib/candidate-composer-install.mjs";
const [checkout,dest,...flags]=process.argv.slice(2),product=managedSignatureRevision(flags),repair=flags.length>0;assert.ok(checkout&&dest);
const run=async opts=>{const result={...await runComposerPair(opts),checks: 2028};phpDirectFinObserved(opts.profile,result);return result;};
await runDirectFinHosts(checkout,dest,{
	product
	, name: "native PHP"
	, hosts: phpFinHosts
	, settings: phpFinSettings
	, trees: phpFinTrees
	, captureTargets: ["c","php-native"]
	, sources: repair?repairedPhpFinSources:phpFinSources
	, inputs: cwd=>phpDirectFinInputs(cwd,repair)
	, tools
	, run
	, observed: phpDirectFinObserved});
