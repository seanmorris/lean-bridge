/** Exercise both genuine author routes with the public PHP 8.3 Composer installation. */
import assert from "node:assert/strict";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {phpDirectFinInputs,phpDirectFinObserved,phpFinHosts,phpFinSettings,phpFinTrees,phpFinSources} from "./lib/candidate-php-direct-fin.mjs";
import {composerTools as tools,runComposerPair} from "./lib/candidate-composer-install.mjs";
const [checkout,dest,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const run=async opts=>{const result={...await runComposerPair(opts),checks:2028};phpDirectFinObserved(opts.profile,result);return result;};
await runDirectFinHosts(checkout,dest,{name: "native PHP",hosts: phpFinHosts,settings: phpFinSettings,trees: phpFinTrees,sources: phpFinSources,inputs: phpDirectFinInputs,tools,run,observed: phpDirectFinObserved});
