/** @file Exercise a paired deployment using only the already-built, authenticated original Workshop and Peer SDKs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {valuesProduct as product} from "./lib/successor-native-values.mjs";
import {moveWorkshopPair} from "./lib/successor-workshop-move.mjs";
import {workshopBuilder as lane,workshopSdk} from "./lib/successor-workshop-sdk.mjs";
import {workshopPins} from "./lib/successor-workshop-contract.mjs";

const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const preflight=dest==="--check-archives",out=resolve(dest),repo=fileURLToPath(new URL("..",import.meta.url));
const verifier=execFileSync("git",["-C",repo,"rev-parse","HEAD"],{encoding: "utf8"}).trim();
const {a,log,events}=singleSuccessorUpload(lane),hash=v=>sha256(canonicalJson(v));
if(!preflight)await mkdir(out);
await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),parent=JSON.parse(raw),{rows,roots}=parent;
	assert.equal(raw.toString(),canonicalJson({product,verifier: lane.verifier,rows,roots}));assert.equal(roots.length,12);assert.equal(new Set(roots).size,12);
	for(const id of roots)assert.match(id,/^[a-f0-9]{64}$/u);assert.equal(rows.length,6);
	const pairs=[],lines=[],compilers={};
	for(const pass of ["first","second"])
	{
		let i=0;
		for(const host of ["c","cpp"])
		{
			const caller=await readFile(join(repo,"tests/fixtures/c-host-members/consumer."+host));assert.equal(sha256(caller),workshopPins[host].caller);
			const command="/usr/bin/"+(host==="c"?"cc":"c++");
			compilers[host]={command,version: execFileSync(command,["-dumpfullversion"],{encoding: "utf8"}).trim(),sha256: sha256(await readFile(command))};
			const packages={};
			for(const route of ["ordinary","peer","reviewed"])
			{
				const sdk=await workshopSdk(root,host,route,pass);assert.deepEqual(sdk.record,rows[i++]);packages[route]=sdk;
				lines.push("verified "+[pass,host,route,sdk.record.archive.sha256].join(" "));
			}
			if(preflight)continue;
			for(const route of ["ordinary","reviewed"])for(const order of [["workshop","peer"],["peer","workshop"]])
			{
				const pair={pass,host,route,...await moveWorkshopPair(packages[route],packages.peer,caller,order)};pairs.push(pair);
				console.log("Workshop deployed",pass,host,route,order.join(","),hash(pair));
			}
		}
	}
	assert.deepEqual(events.filter(l=>/^verified (?:first|second) /u.test(l)),lines);
	if(preflight)
	{console.log("All twelve archive builds authenticated, no downstream client executed.");return;}
	const origin={run: lane.run,job: lane.job,verifier: lane.verifier,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log),comparison: sha256(raw)};
	const result={product,verifier,origin,rows,compilers,pairs};await writeFile(join(out,"comparison.json"),canonicalJson(result),{flag: "wx"});console.log("Workshop paired",hash(result));
});
