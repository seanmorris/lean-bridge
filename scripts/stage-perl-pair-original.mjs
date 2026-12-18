/** @file Authenticate the original three-package host-field release, both cold builds and every original ABI/mode trace before retaining bytes. */
import assert from "node:assert/strict";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {perlPairInputs} from "./lib/perl-pair-inputs.mjs";
import {originalPerlPair,authenticateOriginalPerlPair} from "./lib/perl-pair-original.mjs";
import {perlPairProducer as lane,pairRoutes,checkPairControl,checkPairInstall} from "./lib/candidate-perl-pair-replay.mjs";
import {inspectPerlPairHandoff} from "./lib/candidate-perl-pair-archives.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),hash=v=>sha256(canonicalJson(v)),reference=originalPerlPair(),raw=Buffer.from(canonicalJson(reference)),inputs=await perlPairInputs(cwd,product,reference),{producer: origin,replay: verified}=await authenticateOriginalPerlPair(),a=verified.uploads.receipt;
const read=async p=>{const b=await readFile(p),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;},control=await withBoundedCandidateArchive(origin.uploads.control,null,16,async root=>{
	const c=await read(join(root,"comparison.json"));assert.equal(hash(c),reference.comparison);const rows=[],wanted=["comparison.json"];for(const l of checkPairControl(c,inputs.sources,inputs.history,origin.events))
	{
		const load=async name=>{const path=l.loc+"/"+name+".json";wanted.push(path);return read(join(root,path));};assert.deepEqual(await load("installed"),l.row);rows.push({...l,traces: await load("traces"),files: await load("files")});
	}assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());return {comparison: c,rows};
});await mkdir(out);await mkdir(join(out,"pool"));const retained=new Set(),records={},captures=[];
for(const pass of ["first","second"])await withBoundedCandidateArchive(origin.uploads[pass],null,220,async root=>{
	const wanted=[],opened={},metadata={};for(const route of pairRoutes)
	{
		const dir=join(root,route),pack=await inspectPerlPairHandoff(dir,route,inputs.load,inputs.get);assert.deepEqual(pack.fact,reference.facts[route]);opened[route]=pack;const prepared=await inputs.prepare(route);try
		{
			const receipt=await read(join(dir,"package-set-receipt.json")),api=await read(join(dir,"binding-ir.json")),evidence=await read(join(dir,"host-export-evidence.json"));assert.equal(hash(prepared.configuration),evidence.configurationSha256);let component;for(const p of receipt.packages)await verifiedPerlDistribution(dir,p,pack.fact.packs.component.module,(files)=>{
				if(p.role!=="component")return;component={binding: JSON.parse(files.get("binding-manifest.json")),api: JSON.parse(files.get("binding-ir.json")),evidence: JSON.parse(files.get("elaboration.json")),hostImports: JSON.parse(files.get("host-imports.json")),review: files.has("reviewed-api.json")?JSON.parse(files.get("reviewed-api.json")):null};assert.deepEqual([component.api,component.evidence],[api,evidence]);
			});const data={configuration: prepared.configuration,receipt,api,evidence,component};metadata[route]=data;if(pass==="first")
			{
				records[route]={fact: pack.fact,data};const handoff=join(out,route,"handoff");await mkdir(join(handoff,"archives"),{recursive: true});for(const file of ["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json"])await copyFile(join(dir,file),join(handoff,file));for(const p of receipt.packages)for(const artifact of p.artifacts)
				{
					const pool=join(out,"pool",artifact.sha256+".tar.gz");if(!retained.has(artifact.sha256))
					{await link(join(dir,artifact.path),pool);retained.add(artifact.sha256);}assert.equal(sha256(await readFile(pool)),artifact.sha256);await link(pool,join(handoff,artifact.path));
				}await writeFile(join(out,route,"data.json"),canonicalJson(data),{flag: "wx"});
			}else assert.deepEqual(data,records[route].data);wanted.push(...["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].map(f=>route+"/"+f));
		}finally
		{await prepared.cleanup();}
	}assert.deepEqual(await nativeArtifactPaths(root),wanted.sort());let checked=0;for(const {route,row,traces,files}of control.rows.filter(x=>x.pass===pass))
	{
		const packages={};for(const [role,r,k]of [["Runtime",route,"runtime"],["Gauge",route,"component"],["Inspector","peer","component"]])
		{const pack=opened[r];packages[role]={archive: pack.fact.packs[k].archive,manifest: pack.manifests[k],loader: k==="component"?pack.loader:undefined};}const ref=reference.installs.find(x=>x.loc===[pass,route,row.configuration,row.mode].join("/"));assert.ok(ref);assert.equal(hash(row),ref.original);assert.deepEqual(checkPairInstall(row,traces,files,{configuration: row.configuration,mode: row.mode,executable: control.comparison.tools[row.configuration],packages,clients: inputs.clients}),reference.behavior);checked++;
	}assert.equal(checked,16);captures.push({pass,metadata: hash(metadata),checked});console.log("Authenticated original "+pass+" Gauge/Inspector packages and sixteen ABI/mode install traces");
});assert.equal(retained.size,4);assert.equal(captures[0].metadata,captures[1].metadata);const result={schemaVersion: 1,product,authority: sha256(raw),sourceFiles: inputs.sources,history: inputs.history,verification: {hosted: verified.hosted,log: verified.log,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}},provenance: {hosted: {run: lane.run,job: lane.job,verifier: lane.verifier,attempt: 1},log: sha256(origin.log),comparison: reference.comparison,uploads: origin.pins},captures,records};await writeFile(join(out,"origin.json"),canonicalJson(result),{flag: "wx"});console.log("Retained authenticated original full Perl host-field package sets "+hash(result));
