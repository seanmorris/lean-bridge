/** @file Reconstruct the author and join the two real installed executions to each original systems archive. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkCorpusTap,corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkSystemsNullInputs} from "./repaired-systems-null.mjs";
import {checkFinVendor} from "./candidate-language-fin-archives.mjs";
import {checkSystemsNullCalls,readSystemsNullPackage,systemsHostNull,systemsPositions} from "./candidate-systems-null-packages.mjs";

export const systemsNullJob={verifier: "373e964832177039d6a157ed4665837f9f0bf565",run: 48148123214,job: 147767561612};
const json=async p=>{const b=await readFile(p),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;};
const routes=["ordinary","reviewed"],profiles=Object.keys(systemsHostNull),fixture="tests/fixtures/onboarding/host-null/";
const digest=o=>sha256(canonicalJson(o));
/**
 * Match every file in both builds, including the dependency closure and the shipped IR, to the original job.
 *
 * @param opts - One authenticated route upload.
 * @param opts.root - Original unpacked ZIP.
 * @param opts.route - Matching authoring route.
 * @param opts.cwd - Clean immutable candidate checkout.
 * @param opts.blob - Read a blob from the exact candidate commit.
 * @param opts.comparison - Comparison digest printed by the original job.
 * @param opts.execute - Optional clean downstream execution; never inferred from inspection alone.
 * @param opts.release - Explicit product and verifier for the successor job.
 */
export async function checkSystemsNullRoute({root,route,cwd,blob,comparison,execute,release})
{
	const candidate=release?.candidate??corpusCandidate,verifier=release?.verifier??systemsNullJob.verifier;
	if(release)
	{
		assert.ok(["c601940973e36c37c08b118f29538180f435b2ae",workshopPackageProduct].includes(candidate));assert.match(verifier,/^[a-f0-9]{40}$/u);
	}
	const load=p=>import(pathToFileURL(join(cwd,p)).href);
	const {hostNullReviewedIr,hostNullArities,hostNullProjection}=await load("tests/helpers/host-null-fixture.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{nativeArtifactPaths}=await load("src/build/native-artifacts.mjs");
	const {createComponentPrivateAbi}=await load("src/build/component-callable-adapters.mjs");
	const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
	const review=hostNullReviewedIr(),c=await json(join(root,"comparison.json")),targets=Object.fromEntries(profiles.map(p=>[systemsHostNull[p].target,{name: "host-null-demo",version: "1.0.0"}]));
	assert.equal(digest(c),comparison);assert.deepEqual([c.schemaVersion,c.route,c.group,c.candidate,c.verifier,c.profiles,c.builds.map(x=>x.pass)],[1,route,"systems",candidate,verifier,profiles,["first","second"]]);
	const callers=Object.fromEntries(profiles.map(p=>[p,"tests/fixtures/host-null-consumers/"+p+"."+systemsHostNull[p].ext]));
	const authorNames=["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"];
	const sources=["tests/systems-host-null.test.mjs","scripts/run-host-null-systems-ci.sh","scripts/check-host-null-systems-ci.mjs","tests/helpers/host-null-fixture.mjs","tests/helpers/host-null-systems-installed.mjs","tests/helpers/type-corpus-rust.mjs","tests/helpers/copied-fixture-install.mjs","tests/helpers/fin-container-edge-closure.mjs",...Object.values(callers),...authorNames.map(n=>fixture+n)];
	assert.deepEqual(c.inputs,Object.fromEntries(sources.map(p=>[p,sha256(blob(p))])));
	if(candidate===workshopPackageProduct)checkSystemsNullInputs(c.inputs);
	const config={schemaVersion: 1,modules: ["HostNullDemo"],hostProjections: [hostNullProjection],targets};
	if(route==="ordinary") Object.assign(config,{arities: hostNullArities,exports: review.declarations.map(d=>d.source.declaration)});
	const temp=await mkdtemp(join(tmpdir(),"lb-systems-null-author-"));let tree;
	try
	{
		for(const n of authorNames) await writeFile(join(temp,n),blob(fixture+n),{flag: "wx"});
		await writeFile(join(temp,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(route==="reviewed") await writeFile(join(temp,"reviewed.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		({sourceTreeSha256: tree}=await inspectLeanProject(temp));
	}
	finally
	{await rm(temp,{recursive: true});}
	const handoff=join(root,"first/handoff"),dep=join(root,"first/dependency-handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),Object.keys(targets).sort());assert.equal(receipt.source.treeSha256,tree);
	const {facts}=c.builds[0];assert.deepEqual(c.builds[1].facts,facts);assert.deepEqual([facts.tree,facts.receipt],[tree,result.receiptSha256]);
	const abi=createComponentPrivateAbi(review),by=key=>(a,b)=>a[key].localeCompare(b[key]);
	assert.equal(facts.semantic,digest({...abi,types: abi.types.toSorted(by("id")),callbacks: abi.callbacks.toSorted(by("id")),exports: abi.exports.toSorted(by("bindingId"))}));
	const [profileReceipt]=receipt.profiles;assert.deepEqual(receipt.profiles,[{id: "native-library-v1",bindingIrSha256: facts.binding,runtimeIdentity: profileReceipt.runtimeIdentity}]);
	const data={},inventory=["comparison.json"],artifacts={},observations=[];let lock;
	const first=await json(join(root,"first/report.json")),vendor=first.rustDependencies;
	assert.deepEqual(await nativeArtifactPaths(dep),["rust-dependencies.tar.gz"]);
	const names=["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(p=>p.artifacts.map(a=>a.path))].sort();
	assert.deepEqual(await nativeArtifactPaths(handoff),names);
	for(const [d,files] of [["handoff",names],["dependency-handoff",[vendor.archive]]]) for(const n of files)
	{
		const path=d+"/"+n;inventory.push("first/"+path);artifacts[path]=sha256(await readFile(join(root,"first",path)));
	}
	assert.deepEqual(artifacts,facts.artifacts);
	if(release)
	{
		const roots=new Set();
		for(const b of c.builds)
		{
			assert.deepEqual([b.cache.policy,b.cache.receipt],["off",facts.receipt]);
			for(const h of [b.cache.root,b.cache.output])
			{
				assert.match(h,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(h));roots.add(h);
			}
		}
		for(const n of ["package-set-receipt.json","package-set-receipt.json.sha256"])
		{
			const path="second/handoff/"+n;inventory.push(path);
			assert.deepEqual(await readFile(join(root,path)),await readFile(join(handoff,n)));
		}
		const repeat=await readVerifiedPackageSetReceipt({receiptPath: join(root,"second/handoff/package-set-receipt.json"),artifactRoot: handoff});
		assert.deepEqual(repeat.receipt,receipt);
	}
	for(const p of profiles)
	{
		const pkg=receipt.packages.find(x=>x.target===systemsHostNull[p].target);
		const verified=await readSystemsNullPackage(handoff,pkg,p,{...facts,review: route==="reviewed"?canonicalJson(review):null});
		assert.equal(verified.facts.runtime,profileReceipt.runtimeIdentity);data[p]=verified.facts;if(p==="rust") lock=verified.lock;
	}
	const registry=await checkFinVendor(dep,lock,vendor);
	for(const b of c.builds)
	{
		const dir=join(root,b.pass),r=await json(join(dir,"report.json")),s=await json(join(dir,"summary.json")),v=await json(join(dir,"verified.json")),tap=await readFile(join(dir,"run.tap"));
		assert.deepEqual([b.report,b.summary,b.originalCheck,b.tap],[digest(r),digest(s),digest(v),sha256(tap)]);
		checkCorpusTap(tap.toString(),"installed systems HostNull preserves all five positions on both author routes");
		assert.deepEqual(v,{producerCommit: candidate,routes,profiles,cells: 40,checks: 500,executions: 16});
		assert.deepEqual([s.schemaVersion,s.producerCommit,s.routes.map(x=>x.route),s.cells],[1,candidate,routes,routes.flatMap(route=>profiles.flatMap(profile=>systemsPositions.map(position=>({route,profile,position}))))]);
		assert.deepEqual(s.routes[routes.indexOf(route)],r);assert.deepEqual(r.rustDependencies,vendor);
		assert.deepEqual([r.schemaVersion,r.route,r.profiles,r.producerCommit,r.receiptSha256,r.bindingIrSha256,r.bindingIrSemanticSha256,r.modelSha256,r.sourceTreeSha256,r.packages],[1,route,profiles,candidate,result.receiptSha256,facts.binding,facts.semantic,facts.model,tree,receipt.packages]);
		for(const k of ["sourceRemovedBeforeInstallation","consumerSourceRemovedBeforeRelocatedExecution","installationHandoffRemovedBeforeRelocatedExecution","packageHandoffRetained","rustDependencyHandoffRetained","offlineInstall","compilerFreePath","relocatedInstallation"]) assert.equal(r[k],true,k);
		assert.deepEqual(await json(join(dir,"configuration.json")),config);assert.deepEqual(await readFile(join(dir,"HostNullDemo.lean")),blob(fixture+"HostNullDemo.lean"));
		const files=["summary.json","report.json","verified.json","run.tap","configuration.json","HostNullDemo.lean"];assert.deepEqual(r.observations.map(o=>o.profile),profiles);
		for(const o of r.observations)
		{
			const p=o.profile,n=p+"/consumer."+systemsHostNull[p].ext;files.push(n);assert.deepEqual(await readFile(join(dir,n)),blob(callers[p]));
			checkSystemsNullCalls(o,p,c.inputs[callers[p]],receipt.packages.find(pkg=>pkg.target===systemsHostNull[p].target),data[p]);
			if(candidate===workshopPackageProduct)assert.match(o.executableSha256,/^[0-9a-f]{64}$/u);
		}
		inventory.push(...files.map(n=>b.pass+"/"+n));observations.push(r.observations.map(o=>{const copy={...o};delete copy.packages;return copy;}));
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());
	const builds=c.builds.map(({pass,report,summary,tap,originalCheck})=>({pass,report,summary,tap,originalCheck}));
	const local=execute?await execute({cwd,handoff,dep,receipt,vendor,data,source: p=>blob(callers[p])}):null;
	return {route,comparison,sources: c.inputs,builds,facts,packages: data,registry,observations,local};
}
