/** @file Reinstall from verified archives without any loader assistance, then exercise installed CMake applications. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkSystemsNullRoute} from "./lib/candidate-systems-null-route.mjs";
import {runSystemsNullConsumers} from "./lib/candidate-systems-null-consumers.mjs";
import {testInstalledHandoff} from "./lib/candidate-systems-install-handoff.mjs";
import {checkNullableDeployment,nullableProduct} from "./lib/successor-host-null.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {namedSystemsNullRust} from "./lib/repaired-systems-null.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,route,folder,out,...extra]=args,candidate=repair?workshopPackageProduct:nullableProduct;assert.ok(out&&!extra.length&&["ordinary","reviewed"].includes(route));
const cwd=await realpath(checkout),root=await realpath(folder),verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const git=(...args)=>execFileSync("git",["-C",cwd,...args]);
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const comparison=sha256(await readFile(join(root,"comparison.json"))),blob=p=>git("show",candidate+":"+p);
const execute=async opts=>{
	const direct=await runSystemsNullConsumers({...opts,stock: true});
	const cmake=await testInstalledHandoff(opts.handoff,sha256(await readFile(join(opts.handoff,"package-set-receipt.json"))));
	return {direct,cmake,...repair?{cargo: await namedSystemsNullRust(opts)}:{}};
};
const result=await checkSystemsNullRoute({root,route,cwd,blob,comparison,release: {candidate,verifier},execute});
const positions=await checkNullableDeployment(result);
await writeFile(resolve(out),canonicalJson({candidate,verifier,route,comparison: result.comparison,local: result.local,positions}),{flag: "wx"});
console.log(route+": all "+positions.length+" nullable positions passed without a loader override");
