/** @file Reopen each nested wheel, gem, crate and dependency closure before accepting its caller. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {checkNestedCheckedRecordRustApiProbe,nestedCheckedRecordRustApiProbe,nestedCheckedRecordRustLinker} from "../../tests/helpers/nested-checked-record-rust-install.mjs";
import {checkFinVendor,openPortableRelease} from "./candidate-language-fin-archives.mjs";
import {corpusCandidate as earlierProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {nestedPortableHosts,nestedPortableModes,nestedPortablePaths,nestedPortableReviews,nestedPortableSources,nestedPortableTrees,portableNestedAuthor,portableNestedContract} from "./candidate-portable-nested.mjs";
import {nestedValuesOutput} from "./candidate-portable-nested-clients.mjs";

export const portableNestedVerifier="cfb2d8a08e3c30b15fac301f8c727221ed4e86dc";
export const repairedNestedVerifier="06af623b0e2b7da8987187ed5b3643dbd220953b";
export const repairedNestedJob=[48977392880,150641903880];
const digest=x=>assert.match(x,/^[a-f0-9]{64}$/u),hash=x=>sha256(canonicalJson(x));
const read=async path=>{const b=await readFile(path),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;};
const fixture="tests/fixtures/onboarding/nested-checked-records",module="NestedCheckedRecords.lean",pkgName="nestedcheckedrecords";

/**
 * Inspect one original upload against the immutable author and both original hosted builds.
 *
 * @param options - Selection, extracted ZIP, immutable blob reader and authenticated job log events.
 */
export async function replayNestedPortableSelection(options)
{
	const {root,route,mode,blob,events}=options,{config,review}=portableNestedAuthor(route,mode),c=await read(join(root,"comparison.json"));
	const corpusCandidate=options.repair?workshopPackageProduct:earlierProduct,verifier=options.repair?repairedNestedVerifier:portableNestedVerifier;
	const once=s=>assert.equal(events.filter(e=>e===s).length,1,s),prefix=route+" "+mode+" ";
	assert.deepEqual([c.schemaVersion,c.candidate,c.verifier,c.route,c.mode,c.sourceSet,c.reviewSha],[1,corpusCandidate,verifier,route,mode,nestedPortableSources,nestedPortableReviews[mode]]);
	once(prefix+"nested installed receipt "+hash(c));
	const sources={},get=(commit,p)=>{const b=blob(commit,p);sources[p]=sha256(b);return b;};
	const work=await mkdtemp(join(tmpdir(),"replay-nested-author-"));let tree;
	try
	{
		const project=join(work,"author");await mkdir(project);
		for(const file of ["LICENSE",module,"lean-toolchain","lakefile.toml","package.json"])
			await writeFile(join(project,file),get(corpusCandidate,fixture+"/"+file),{flag: "wx"});
		for(const [file,value] of [["lean-bridge.exports.json",config],...route==="reviewed"?[["api.binding-ir.json",review]]:[]])
		{
			const original=await readFile(join(root,file));assert.equal(original.toString(),canonicalJson(value));await writeFile(join(project,file),original,{flag: "wx"});
		}
		tree=(await inspectLeanProject(project)).sourceTreeSha256;assert.equal(tree,nestedPortableTrees[route][mode]);
	}
	finally
	{await rm(work,{recursive: true});}
	const clients={};for(const [h,[ext]] of Object.entries(nestedPortableHosts))
		clients[h]=[sha256(get(corpusCandidate,"tests/fixtures/nested-checked-record-consumers/"+h+"."+ext)),sha256(get(verifier,"scripts/fixtures/candidate-nested-values/values."+ext))];
	assert.equal(hash(sources),nestedPortableSources);assert.deepEqual(c.sources,sources);assert.equal(hash(review),c.reviewSha);
	const mb=await readFile(join(root,"model.json")),model=JSON.parse(mb),binding=hashBindingIr(model.bindingIr),lean=blob(corpusCandidate,fixture+"/"+module);
	assert.deepEqual([model.bindingIrSha256,model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.modules.find(v=>v.module==="NestedCheckedRecords").source.sha256],[binding,tree,sha256(lean)]);
	assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(review):null);
	const contract=portableNestedContract(model.bindingIr,mode,lean);assert.deepEqual(c.expected,contract);
	const dir=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(config.targets).sort());const runtime=receipt.packages[0].runtimeIdentity;
	assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: binding,runtimeIdentity: runtime}]);
	const identity={tree,model: sha256(mb),binding,receipt: result.receiptSha256,archives: receipt.packages.map(p=>p.artifacts)};assert.deepEqual(c.builds,[identity,identity]);
	for(const pass of ["first","second"])once(prefix+pass+" nested package set "+identity.receipt);
	const hosts=Object.keys(nestedPortableHosts),rows={},names=["comparison.json","handoff","lean-bridge.exports.json","model.json","vendor",...route==="reviewed"?["api.binding-ir.json"]:[]];
	assert.deepEqual(c.unavailable,hosts.filter(h=>!Object.hasOwn(c.runs,h)));assert.deepEqual(Object.keys(c.runs).sort(),hosts.filter(h=>!c.unavailable.includes(h)));
	assert.deepEqual(c.tools.python,["Python 3.11.18","Python 3.12.16"]);for(const [k,rx] of [["ruby",/^ruby 3\.3\.12 /u],["rustc",/^rustc 1\.90\.0 /u],["cargo",/^cargo 1\.90\.0 /u]])assert.match(c.tools[k],rx);
	for(const h of hosts)
	{
		const p=receipt.packages.find(x=>x.target===nestedPortableHosts[h][1]),a=p.artifacts[0],o=await openPortableRelease(dir,p,pkgName,"lean_"+pkgName,"lean-bridge-ordinary-python-package");
		assert.deepEqual(o.members.get(o.base+"component/model.json"),mb);assert.deepEqual(JSON.parse(o.members.get(o.base+"component/binding-ir.json")),model.bindingIr);
		assert.deepEqual([o.embedded.sourceIdentity,o.embedded.bindingIrSha256,o.embedded.runtimeIdentity],[model.sourceIdentity,binding,runtime]);assert.equal(sha256(o.members.get(o.base+"runtime.json")),runtime);
		const facts={archive: a.sha256,inner: o.inner,inventory: hash(o.embedded.files)};rows[h]=facts;
		if(h==="rust")facts.vendor=await checkFinVendor(join(root,"vendor"),o.lock);
		if(c.unavailable.includes(h))continue;
		const api=await import("../../tests/helpers/nested-checked-record-"+h+"-fixture.mjs"),label=h[0].toUpperCase()+h.slice(1),traces=h==="python"?c.runs[h]:[c.runs[h]];
		if(h==="python")
		{
			const meta=o.members.get(o.distribution+".dist-info/METADATA").toString().split("\n\n",1)[0].split("\n");assert.ok(meta.includes("Requires-Python: >=3.11"));
			const requires=meta.filter(s=>s.startsWith("Requires-Dist: ")).map(s=>s.slice(15));
			assert.deepEqual(traces.map(x=>[x.version,x.inner,x.requires,x.resolvedOffline]),c.tools.python.map(v=>[v.slice("Python ".length),o.inner,requires,true]));
			assert.notEqual(traces[0].interpreter,traces[1].interpreter);assert.equal(traces[1].dependency,null);
			if(requires.length)
			{
				assert.deepEqual(requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);const version="4.16.0",archive="typing_extensions-"+version+"-py3-none-any.whl";
				const b=await readFile(join(root,archive));names.push(archive);assert.equal(sha256(b),pythonTypingWheels[version]);assert.deepEqual(traces[0].dependency,{name: "typing_extensions",version,archive,bytes: b.length,sha256: sha256(b)});
			}
			else assert.equal(traces[0].dependency,null);
		}
		for(const t of traces)
		{
			assert.deepEqual([t.source,t.bounds,t.archive],[...clients[h],a.sha256]);assert.deepEqual(t.observations.map(x=>x.relocated),[false,true]);assert.deepEqual(t.observations[0].outputs,t.observations[1].outputs);
			for(const {outputs} of t.observations)
			{assert.equal(outputs.length,2);api["parseNestedCheckedRecord"+label+"Result"](outputs[0],mode);assert.equal(outputs[1],nestedValuesOutput);}
			if(h==="rust")
			{
				const controls=join(root,"rust-controls"),record=await read(join(controls,"installation.json")),probe=await read(join(controls,"api-probe.json"));names.push("rust-controls");
				assert.deepEqual(record.apiProbe,probe);assert.deepEqual(record.api,checkNestedCheckedRecordRustApiProbe(probe,mode));assert.equal(hash(record),t.controls);
				facts.api=record.api;
				assert.deepEqual([t.registry,t.sourceRemoved,t.executables["nested-consumer"],record.offline,record.emptyCargoHome,record.linkOnly,record.crateReceiptSha256],[facts.vendor.archive,true,record.executableSha256,true,true,true,o.inner]);
				assert.equal((await readFile(join(controls,"api-probe.rs"))).toString(),nestedCheckedRecordRustApiProbe);assert.equal((await readFile(join(controls,"link-only"))).toString(),nestedCheckedRecordRustLinker);
				assert.equal(sha256(await readFile(join(controls,"consumer.Cargo.lock"))),t.lock);for(const v of Object.values(t.executables))digest(v);assert.notEqual(t.executables.values,record.executableSha256);
			}
			else digest(t.interpreter);
		}
		facts.runs=traces;once(prefix+h+" installed nested observations "+hash(c.runs[h]));
	}
	const entries=await readdir(root);if(c.unavailable.includes("rust") && entries.includes("rust-controls"))names.push("rust-controls");assert.deepEqual(entries.sort(),names.sort());
	return {route,mode,comparison: hash(c),...identity,contract,runtime,review: c.reviewSha,tools: c.tools,sourceSet: c.sourceSet,rows,unavailable: c.unavailable};
}

/**
 * A host counts only when both independent authors supplied both the full and the restricted API.
 *
 * @param routes - Replayed selections in the expected producer order.
 * @param conclusion - Authenticated terminal job conclusion.
 */
export function qualifyNestedPortableHosts(routes,conclusion)
{
	assert.ok(["success","failure"].includes(conclusion));
	assert.deepEqual(routes.map(r=>[r.mode,r.route]),nestedPortableModes.flatMap(m=>nestedPortablePaths.map(p=>[m,p])));
	for(const k of ["tree","model","receipt","comparison"])assert.equal(new Set(routes.map(r=>r[k])).size,4,k);
	assert.equal(new Set(routes.flatMap(r=>r.archives.flat().map(a=>a.sha256))).size,12);
	const hosts=Object.keys(nestedPortableHosts);
	for(const row of routes)
	{
		assert.deepEqual(row.tools,routes[0].tools);const peer=routes.find(r=>r.mode===row.mode && r.route!==row.route);
		for(const k of ["review","contract","sourceSet"])assert.deepEqual(row[k],peer[k]);assert.deepEqual(row.rows.rust.vendor,peer.rows.rust.vendor);
		assert.deepEqual(Object.keys(row.rows).sort(),hosts);assert.deepEqual(row.unavailable,hosts.filter(h=>!row.rows[h].runs?.length));
	}
	const qualified=hosts.filter(h=>routes.every(r=>!r.unavailable.includes(h)));
	assert.ok(qualified.length);if(conclusion==="success")assert.deepEqual(qualified,hosts);return qualified;
}
