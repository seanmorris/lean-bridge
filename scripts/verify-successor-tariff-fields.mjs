/** @file Exercise real public closure slots from the original immutable Tariff SDKs; never rebuild Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {callbackSdkMove} from "./lib/candidate-callback-sdk-move.mjs";
import {exchangeBindingHash} from "./lib/candidate-exchange-placements.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {nativeFunctionsLane as lane} from "./lib/successor-native-functions-upload.mjs";
import {tariffOrigin,tariffParent,tariffPasses,tariffHash,tariffOutput,tariffFieldSites,tariffFieldPositions,tariffTrialInputs} from "./lib/successor-tariff-fields.mjs";

const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const headers=dest==="--check-headers",parent=await tariffOrigin(),{a,log}=singleSuccessorUpload(lane);
assert.deepEqual([a.id,a.digest,a.size_in_bytes,sha256(log)],[parent.hosted.upload,parent.hosted.digest,parent.hosted.bytes,parent.hosted.log]);
const verifier=execFileSync("git",["rev-parse","HEAD"],{encoding: "utf8"}).trim();
if(!headers)await mkdir(resolve(dest));
await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	assert.equal(sha256(await readFile(join(root,"comparison.json"))),parent.comparison);
	const trials=[];
	for(const pass of tariffPasses)for(const [i,original] of parent.rows.entries())
	{
		const {row,caller}=await tariffTrialInputs(parent,i,pass),dir=join(root,pass);
		const model=JSON.parse(await readFile(join(dir,"author",row.route,"model.json")));
		assert.equal(tariffHash(model),row.model);assert.equal(exchangeBindingHash(model.bindingIr),row.binding);
		const sites=tariffFieldSites(model.bindingIr),packageSet=join("sets",row.route);
		assert.equal(sha256(await readFile(join(dir,packageSet,"package-set-receipt.json"))),row.receipt);
		// The two producer passes compared byte-for-byte. The original ZIP stores one copy of each SDK.
		const file=join(root,"first",packageSet,row.archive.path),bytes=await readFile(file);
		assert.deepEqual([bytes.length,sha256(bytes)],[row.archive.bytes,row.archive.sha256]);
		if(headers)
		{
			if(pass!=="first")continue;
			const scratch=await mkdtemp(join(tmpdir(),"tariff-headers-"));
			try
			{
				const stem=basename(row.archive.path,".tar.gz"),cpp=row.profile==="cpp";
				execFileSync("tar",["-xzf",file,"--no-same-owner","-C",scratch,"--wildcards",stem+"/include/*"]);
				execFileSync(cpp?"/usr/bin/c++":"/usr/bin/cc",["-x",cpp?"c++":"c",cpp?"-std=c++20":"-std=c11","-fsyntax-only","-Wall","-Wextra","-Werror","-UNDEBUG","-I",join(scratch,stem,"include"),"-"],{input: caller});
			}
			finally
			{await rm(scratch,{recursive: true});}
			console.log("Public headers checked",row.route,row.profile);continue;
		}
		const trial=await callbackSdkMove(row,bytes,caller,{normalize: out=>{assert.equal(out,tariffOutput);return out;}});
		const t={pass,host: original.host,route: row.route,model: row.model,binding: row.binding,sites,trial};trials.push(t);
		console.log("Tariff deployed",pass,t.host,t.route,tariffHash(t));
	}
	if(headers)return;
	const data={product: parent.product,verifier,parent: tariffParent,origin: parent.hosted,trials};
	await tariffFieldPositions(data,parent);
	await writeFile(join(resolve(dest),"comparison.json"),canonicalJson(data),{flag: "wx"});
	console.log("Tariff paired",tariffHash(data));
});
