/** @file Run the two author releases serially with stock cpanm, recording both install modes for every ABI. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
const [producer,stage,bins,results,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
const receipts=resolve(results);await mkdir(receipts);
const run=(script,args)=>process.stdout.write(runCleanStockApplication(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),...args],{timeout: 0}));
for(const route of ["ordinary-source","reviewed-ir"])for(const abi of perlProofConfigs)
	run("./reinstall-perl-owned-records.mjs",[stage,bins,route,abi,join(receipts,route+"-"+abi+".json"),"--recursive"]);
run("./collect-perl-recursive-installs.mjs",[producer,stage,receipts,out]);
