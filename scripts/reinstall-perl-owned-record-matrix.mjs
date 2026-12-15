/** @file Run the 32 independent stock CPAN applications sequentially, then validate all their receipts. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {ownedCheckedRecordHostedRoutes as routes} from "../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {perlAbis} from "./lib/native-perl-candidate.mjs";
const [stage,bins,results,out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length);
const dir=resolve(results);await mkdir(dir);
const run=(script,args)=>process.stdout.write(runCleanStockApplication(process.execPath,[fileURLToPath(new URL(script,import.meta.url)),...args],{timeout: 0}));
for(const route of routes)for(const abi of perlAbis)run("./reinstall-perl-owned-records.mjs",[stage,bins,route,abi,join(dir,route+"-"+abi+".json")]);
run("./collect-perl-owned-records.mjs",[stage,dir,out]);
