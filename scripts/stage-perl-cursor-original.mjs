/** @file Reopen both original full CPAN Dials build sets and all original installed traces before retaining exact packages and metadata. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths,validateNativeElf} from "../src/build/native-artifacts.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {dialsRoutes as routes} from "./lib/candidate-dials.mjs";
import {perlCursorInputs} from "./lib/candidate-perl-immediate.mjs";
import {authenticateOriginalPerlCursor,originalCursorProducer as lane,perlCursorAuthority} from "./lib/perl-cursor-original.mjs";
import {inspectPerlCursorHandoff} from "./lib/candidate-perl-cursor-archives.mjs";
import {checkCursorControl,checkCursorInstall} from "./lib/candidate-perl-cursor-replay.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),hash=v=>sha256(canonicalJson(v));process.chdir(cwd);const inputs=await perlCursorInputs(cwd),{reference,producer: origin,replay}=await authenticateOriginalPerlCursor();assert.deepEqual(inputs.sources,reference.sourceFiles);const templates={build: await readFile(join(cwd,"src/backends/perl/Build.pm")),header: await readFile(join(cwd,"src/backends/perl/sync-wire.h"))},read=async path=>{const raw=await readFile(path),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
const control=await withBoundedCandidateArchive(origin.uploads.control,null,16,async root=>{
	const comparison=await read(join(root,"comparison.json"));assert.equal(hash(comparison),reference.comparison);const rows=[],wanted=["comparison.json"];for(const l of checkCursorControl(comparison,lane.verifier,inputs.sources,origin.events))
	{
		const load=async name=>{const path=l.loc+"/"+name+".json";wanted.push(path);return read(join(root,path));};assert.deepEqual(await load("installed"),l.row);rows.push({...l,traces: await load("traces"),files: await load("files")});
	}assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());return {comparison,rows};
});await mkdir(out);await mkdir(join(out,"pool"));const retained=new Set(),records={},captures=[];
for(const pass of ["first","second"])await withBoundedCandidateArchive(origin.uploads[pass],null,220,async root=>{
	const wanted=[],opened={},metadata={};for(const route of routes)
	{
		const dir=join(root,route),pack=await inspectPerlCursorHandoff(dir,route,inputs,templates);assert.deepEqual(pack.fact,reference.facts[route]);opened[route]=pack;const configuration=await read(join(dir,"lean-bridge.exports.json")),receipt=await read(join(dir,"package-set-receipt.json")),api=await read(join(dir,"binding-ir.json")),evidence=await read(join(dir,"host-export-evidence.json"));assert.deepEqual(configuration,inputs.configs[route]);assert.equal(hash(configuration),evidence.configurationSha256);assert.equal(hash(evidence.lake.resolution),evidence.lake.resolutionSha256);assert.equal(evidence.lake.snapshotSha256,evidence.lake.resolution.snapshotSha256);let component;const roles={};for(const p of receipt.packages)await verifiedPerlDistribution(dir,p,"LeanBridge::Dials",(files,manifest)=>{
			for(const [name,b]of files)if(name.endsWith(".so"))validateNativeElf(b);roles[p.role]={manifest,files: Object.fromEntries([...files].map(([name,b])=>[name,{bytes: b.length,sha256: sha256(b)}]))};if(p.role!=="component")return;component={binding: JSON.parse(files.get("binding-manifest.json")),api: JSON.parse(files.get("binding-ir.json")),evidence: JSON.parse(files.get("elaboration.json"))};assert.deepEqual([component.api,component.evidence,component.binding],[api,evidence,manifest.syncIO]);
		});assert.ok(component);const data={configuration,receipt,api,evidence,component},opening={fact: pack.fact,roles};metadata[route]={data,opened: opening};if(pass==="first")
		{
			records[route]={data,opened: opening};const handoff=join(out,route,"handoff");await mkdir(join(handoff,"archives"),{recursive: true});const names=["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json","lean-bridge.exports.json",...route==="reviewed-ir"?["dials.binding-ir.json"]:[]];for(const name of names)await copyFile(join(dir,name),join(handoff,name));for(const p of receipt.packages)for(const artifact of p.artifacts)
			{
				const pool=join(out,"pool",artifact.sha256+".tar.gz");if(!retained.has(artifact.sha256))
				{await link(join(dir,artifact.path),pool);retained.add(artifact.sha256);}assert.equal(sha256(await readFile(pool)),artifact.sha256);await link(pool,join(handoff,artifact.path));
			}await writeFile(join(out,route,"data.json"),canonicalJson(data),{flag: "wx"});
		}else assert.deepEqual(metadata[route],records[route]);wanted.push(...["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json","lean-bridge.exports.json",...route==="reviewed-ir"?["dials.binding-ir.json"]:[],...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].map(f=>route+"/"+f));
	}assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());let checked=0;for(const {loc,route,row,traces,files}of control.rows.filter(x=>x.pass===pass))
	{
		const ref=reference.installs.find(x=>x.loc===loc);assert.ok(ref);assert.equal(hash(row),ref.original);assert.deepEqual(checkCursorInstall(row,traces,files,{configuration: row.configuration,mode: row.mode,executable: control.comparison.tools[row.configuration],components: opened[route].components}),reference.behavior);checked++;
	}assert.equal(checked,16);captures.push({pass,metadata: hash(metadata),checked});console.log("Authenticated original "+pass+" complete Dials packages and sixteen ABI/mode traces");
});assert.equal(retained.size,3);assert.equal(captures[0].metadata,captures[1].metadata);const a=replay.uploads.receipt,result={schemaVersion: 1,product,authority: perlCursorAuthority,sourceFiles: inputs.sources,verification: {hosted: replay.hosted,log: replay.log,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}},provenance: {hosted: {run: lane.run,job: lane.job,verifier: lane.verifier,attempt: 1},log: sha256(origin.log),comparison: reference.comparison,uploads: origin.pins},captures,records};await writeFile(join(out,"origin.json"),canonicalJson(result),{flag: "wx"});const contracts={schemaVersion: 1,authority: perlCursorAuthority,sourceFiles: inputs.sources,facts: reference.facts,metadata: Object.fromEntries(routes.map(route=>{const {data,opened}=records[route];return [route,{...Object.fromEntries(Object.entries(data).map(([key,value])=>[key,hash(value)])),data: hash(data),snapshot: data.evidence.lake.snapshotSha256,resolution: data.evidence.lake.resolutionSha256,opened: hash(opened)}];}))};await writeFile(join(out,"contracts.json"),canonicalJson(contracts),{flag: "wx"});console.log("Retained authenticated original complete Perl iterator packages "+hash(result)+" contracts "+hash(contracts));
