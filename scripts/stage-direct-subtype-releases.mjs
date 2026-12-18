/** @file Stage original release bytes and unmodified callers for separate downstream package-manager processes. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve,basename} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {openDirectPackages} from "./lib/candidate-direct-subtype-replay.mjs";
import {adaptSubtypeCaller,subtypeHosts,subtypeInputs,subtypePins} from "./lib/candidate-direct-subtype.mjs";
import {originalDirectSubtype,repairedDirectInputs,subtypeHistoryPin} from "./lib/repaired-direct-subtype-inputs.mjs";
import {inspectRepairedDirectSubtype} from "./lib/repaired-direct-subtype-builds.mjs";
import {directSubtypeOriginals,repairedSubtypeVerifier} from "./lib/repaired-direct-subtype-origin.mjs";
const [checkout,out,...flags]=process.argv.slice(2);assert.ok(out);
const repair=flags[0]==="--repair";assert.ok(repair?flags.length===3&&flags.slice(1).every(s=>/^[1-9]\d*$/u.test(s)):!flags.length);
const cwd=await realpath(checkout),product=repair?workshopPackageProduct:corpusCandidate,history=await originalDirectSubtype();
const origin=directSubtypeOriginals(product,history,Number(flags[1]),Number(flags[2]));
const inputs=repair?await repairedDirectInputs(cwd):await subtypeInputs(cwd),hash=o=>sha256(canonicalJson(o));
if(!repair)assert.equal(hash(inputs.sources),subtypePins.sources);
const dest=resolve(out),scratch=await mkdtemp(join(dirname(dest),".lb-direct-subtype-")),root=join(scratch,"work"),saved=join(scratch,"stock");
const copy=(from,to)=>cp(from,to,{recursive: true,force: false,errorOnExist: true});
try
{
	await mkdir(root);await mkdir(saved);const routes={},uploads={};
	for(const [route,a] of Object.entries(origin.uploads))
	{
		const dest=join(saved,route),old=history.records[route];await mkdir(dest);
		await withBoundedCandidateArchive(a,null,320,async dir=>{
			if(repair)await copy(dir,join(root,route));
			const g=JSON.parse(await readFile(join(dir,"group.json")));if(!repair)assert.deepEqual(g,old.group);
			const model=await readFile(join(dir,"first/model.json")),{packages,release,receipt}=await openDirectPackages(dir,model,inputs);
			assert.deepEqual([packages,release],[old.packages,old.release]);assert.equal(sha256(model),release.model);
			await copy(join(dir,"handoff"),join(dest,"handoff"));await copy(join(dir,"vendor"),join(dest,"vendor"));
			const programs={};for(const [h,settings] of Object.entries(subtypeHosts))
{
				const f=join(dest,h);await mkdir(f);const [src,bounds]=[inputs.client[h],inputs.bounds[h]].map(b=>adaptSubtypeCaller(b,route));
				await writeFile(join(f,basename(settings.caller)),src,{flag: "wx"});await writeFile(join(f,basename(settings.boundary)),bounds,{flag: "wx"});
				programs[h]=[sha256(src),sha256(bounds)];
}
			routes[route]={receipt: release.receipt,tree: receipt.source.treeSha256,archives: release.archives,programs,group: hash(g)};
			uploads[route]={id: a.id,bytes: a.size_in_bytes,digest: a.digest};
		});
	}
	assert.equal(hash(Object.fromEntries(Object.entries(routes).map(([r,v])=>[r,v.group]))),origin.comparison);
	const builds=repair?await inspectRepairedDirectSubtype(cwd,root,repairedSubtypeVerifier):null;
	if(repair)assert.equal(hash(builds),origin.captures);
	const summary={scope: "direct-subtype-stock-handoffs",product,source: subtypeHistoryPin,origin: {...origin.hosted,log: origin.log,uploads},comparison: origin.comparison,builds,routes};
	const raw=canonicalJson(summary);await writeFile(join(saved,"stage.json"),raw,{flag: "wx"});await mkdir(dest);await rename(saved,dest);
	console.log("Verified two author handoffs for NuGet, RubyGems, Cargo and Composer:",sha256(raw));
}finally
{await rm(scratch,{recursive: true});}
