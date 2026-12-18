/** @file Only compile downstream Unit clients: the canonical SDKs and both source routes already exist in verified Actions uploads. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {nestedProduct as product} from "./lib/successor-native-nested.mjs";
import {unitInputs,unitArchive,unitPasses,unitRoutes,unitContract,nativeUnitPositions} from "./lib/successor-native-unit.mjs";
import {checkValueTrial} from "./lib/successor-native-values.mjs";

const [destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);
const verifier=execFileSync("git",["rev-parse","HEAD"],{cwd: fileURLToPath(new URL("..",import.meta.url)),encoding: "utf8"}).trim();
const rows=[],compilers={},preflight=destination==="--preflight",archiveCheck=destination==="--check-archives",out=resolve(destination),hash=v=>sha256(canonicalJson(v));
if(!preflight&&!archiveCheck)await mkdir(out);
for(const host of ["c","cpp"])
{
	const {parent,pin,caller}=await unitInputs(host),h=parent.hosted;
	if(preflight)continue;
	const command="/usr/bin/"+(host==="c"?"cc":"c++");compilers[host]={command,version: execFileSync(command,["-dumpfullversion"],{encoding: "utf8"}).trim(),sha256: sha256(await readFile(command))};
	await withBoundedCandidateArchive({id: h.upload,size_in_bytes: h.bytes,digest: h.digest},null,125,async root=>{
		for(const route of unitRoutes)
		{
			const trials={};let row;
			for(const pass of unitPasses)
			{
				const original=await unitArchive(root,host,pass,route,parent.routes[route]);if(row)assert.deepEqual(original.row,row);else row=original.row;
				if(archiveCheck)continue;
				const trial=await callbackSdkMove(row,original.bytes,caller,{});checkValueTrial(trial,row,"unit",row.selected);trials[pass]=trial;
				console.log("Unit",host,route,pass,"verified",hash({row,trial}));
			}
			rows.push({parent: pin,contract: unitContract,row,trials});
		}
	});
}
if(preflight)console.log("Verified both successor two-build parent receipts and both original Unit applications");
else if(archiveCheck)console.log("Verified both original ZIPs, all eight release records and both host-specific pkg-config coordinates; no client executed");
else
{
	await nativeUnitPositions(rows);const result={product,verifier,compilers,rows};await writeFile(join(out,"comparison.json"),canonicalJson(result),{flag: "wx"});
	console.log("Unit paired",hash(result));
}
