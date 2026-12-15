/** @file Join a successful cold-built upload and independent name-based installs for each revision. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {languageProofClients,languageProofTest} from "./language-proof-acceptance.mjs";
import {languageProofBounds} from "./language-proof-boundaries.mjs";
import {languageProofRustImage} from "./language-proof-rust-runtime.mjs";
import {languageProofRun,languageProofVerifier} from "./installed-language-proof-origin.mjs";
import {checkPackagedProofPythonFloors,pythonProofProbeSha256} from "./candidate-proof-python.mjs";
import {namedReleaseWheelReport} from "./successor-scripting-null-install.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const origins={
	earlier: {
		product: successorNpmProduct
		, job: 150918479760
		, log: "eccb20b754182c1bb263031ef4ac956cbe8345c1edb2b9780cc52924d4cb94d4"
		, python: [16654932305,102831405,"f2981d979724879b8b4cda1ca3dcd44d250704975ff9425d19943c83c3464ad6","24e498d45f40f2fdfbe79585d4098ec9ac9224fcb58a1cd43a5ff7c9567b7341"]
		, ruby: [16655001672,100288673,"51d00924d2bf3f919855dcd0e27e03e8a77452cba2ee612146fb1e6675f7e09e","e8770dfad8763ee1d84153885108282a13e2473ac1ade91cc342421ca26cc6b3"]
		, rust: [16655655127,105437235,"54b70f31ebcb9ea88f274cff123b229917bbcbf7e2d9fa74905ece4c6af3e5fe","107d778688e1c5a7af36f015be30ead0882af337c4f50887f485590e0ec706a6"]}
	, repaired: {
		product: workshopPackageProduct
		, job: 150918479875
		, log: "8c3c3aaab4431dd5f7fe0f1722c28b1ac1511886e0d02807091b429c3894f860"
		, python: [16655105673,102831406,"a37f2d7d72490f74d7686d456eb39880521dd5283216949b7892a4eb7efeda30","a2b8e0dbb9d68b7e7d0650885d7653a4da22d1266f9bd3983476e893a0b4bf59"]
		, ruby: [16654612703,100288673,"2060bc6fe70bd00bfee5504a0793cfba2c6dc94454c2e35365ddf6c73bb86f26","e6a1ac08d464f3ceb5ab70d9b2035c43124865d89d4db3ddf1376df7aee44e1a"]
		, rust: [16655331269,105437237,"ae7a4d7b358f2df307d7cd5f0b6ed75249dbc4fa7ef62bed8c4db671d6f65013","5b72bb7644c2ae08b9f35581f996ab00056bddfdb2c0fe4e0660b91f46186818"]}
};
const hash=o=>sha256(canonicalJson(o)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u),routes=["ordinary","reviewed"];
const stdout=p=>"direct-proof-"+p+":1005\n",edges="0,2147483647,4294967295\n";
/**
 * Compare the stock proof client with the exact archive for its language and author route.
 *
 * @param p - Native language profile selected by the producer.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param row - Recorded observations for one author route.
 * @param app - Independent stock application observations.
 */
function checkStock(p,route,row,app)
{
	const c=languageProofClients[p],[b]=row.builds,[a]=b.archives,name="directprooferasure",versions=p==="python"?["3.11.18","3.12.16"]:["3.3.12"];
	const bound=sha256(languageProofBounds[p]);
	assert.deepEqual([app.route,app.archive,app.receipt],[route,a,b.receipt]);
	if(p==="rust")
	{
		assert.equal(app.applications.length,1);const [r]=app.applications;
		assert.deepEqual([r.archive,r.source,r.bounds,r.registry,r.sourceRemoved,r.rustc],[a.sha256,c.caller,bound,row.dependencies.sha256,true,"rustc 1.90.0 (1159e78c4 2025-09-14)"]);
		assert.match(r.cargo,/^cargo 1\.90\.0 /u);
		assert.equal(r.image,languageProofRustImage);
		const deps=Object.fromEntries(row.dependencies.packages.map(v=>[v.directory,v.checksum]));
		assert.deepEqual(r.resolution,{requested: [name+"=1.0.0"],selected: {...deps,[name+"-1.0.0"]: a.sha256},source: "registry+https://github.com/rust-lang/crates.io-index"});
		assert.deepEqual(Object.keys(r.executables).sort(),["bounds","consumer"]);for(const v of [r.inner,r.manifest,r.lock,...Object.values(r.executables)])digest(v);
		assert.deepEqual(r.observations,[false,true].map(relocated=>({relocated,outputs: [stdout(p),edges]})));
		assert.deepEqual([r.rejected.source,r.rejected.exit,r.rejected.code],[sha256(c.invalid),101,"E0061"]);assert.match(r.rejected.message,/takes 1 argument but 3 arguments were supplied/u);
		assert.equal(r.inner,row.observation.closure.receiptSha256);
		return;
	}
	assert.deepEqual(app.applications.map(r=>r.version),versions);
	if(p==="python")
	{
		assert.equal(row.floors.probe,pythonProofProbeSha256);assert.equal(row.floors.archiveSha256,a.sha256);assert.equal(row.floors.caller,c.caller);
		checkPackagedProofPythonFloors(row.floors.rows,route,app.applications[0].inner);
		assert.notEqual(app.applications[0].interpreter,app.applications[1].interpreter);
	}
	for(const [j,r] of app.applications.entries())
	{
		assert.deepEqual([r.profile,r.caller,r.probe,r.negative,r.archive],[p,c.caller,bound,sha256(c.invalid),a.sha256]);for(const k of ["inner","files","interpreter"])digest(r[k]);
		const diag=p==="python"?"takes 1 positional argument but 3 were given":"wrong number of arguments (given 3, expected 1)";
		assert.deepEqual(r.stages,[false,true].map(relocated=>({relocated,stdout: stdout(p),bounds: edges,rejected: {exit: 1,diagnostic: diag}})));
		const resolver=r.resolution,file=a.path.slice("archives/".length);
		if(p==="python")
		{
			assert.deepEqual(resolver,namedReleaseWheelReport(name,resolver.report,"/wheelhouse/"+file,a.sha256));
			assert.equal(resolver.report.environment.python_full_version,r.version);assert.equal(row.floors.rows[j].innerReceipt,r.inner);
		}else
		{
			const full=file.slice(0,-4);assert.match(resolver.toolVersion,/^\d+\.\d+\.\d+$/u);
			assert.deepEqual(resolver,{requested: [name+"=1.0.0"],selected: name,version: "1.0.0",file,archive: a.sha256,manager: "gem",toolVersion: resolver.toolVersion,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]});
			assert.equal(row.observation.closure.receiptSha256,r.inner);
		}
	}
}
/**
 * Verify proof erasure before and after relocation for one language profile.
 *
 * @param profile - Selected host and toolchain profile.
 * @param pair - Paired producer and application records for the original and repaired releases.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function languageProofPositions(profile,pair,occupied)
{
	assert.ok(Object.hasOwn(languageProofClients,profile));assert.deepEqual(Object.keys(pair).sort(),["earlier","repaired"]);const c=languageProofClients[profile];
	for(const [kind,o] of Object.entries(origins))
	{
		const {product,job,log}=o,[upload,bytes,zip,pin]=o[profile],{producer,application}=pair[kind],{hosted,comparison,...record}=producer;
		assert.deepEqual(hosted,{job,log,upload,bytes,attempt: 1,run: languageProofRun,digest: "sha256:"+zip});
		assert.deepEqual([comparison,hash(record),record.product,record.profile,record.test,record.verifier],[pin,pin,product,profile,languageProofTest,languageProofVerifier]);
		assert.deepEqual([application.product,application.profile,application.hosted,application.producer,application.scope],[product,profile,hosted,hash(producer),"installed-proof-free-language-signature"]);
		assert.deepEqual(record.rows.map(r=>r.route),routes);assert.deepEqual(application.installs.map(v=>v.route),routes);const roots=new Set();
		for(const [i,r] of record.rows.entries())
		{
			const route=routes[i];assert.deepEqual(r.summary,{profile,route,producerCommit: product,checks: 1005,executions: 2,rejectedProofArguments: 1});
			assert.deepEqual([r.caller,r.negative,r.builds.length],[c.caller,sha256(c.invalid),2]);assert.deepEqual(relocatedBuildFacts(r.builds[0]),relocatedBuildFacts(r.builds[1]));
			for(const b of r.builds)
			{assert.deepEqual([b.tree,b.route,b.cache,b.targets],[c[route],route,{policy: "off",directory: null},[c.target]]);
				for(const v of [b.author,b.output])
				{digest(v);assert.ok(!roots.has(v));roots.add(v);}}
			checkStock(profile,route,r,application.installs[i]);
		}
		assert.equal(roots.size,8);
	}
	for(const i of [0,1])
	{
		const a=pair.earlier,b=pair.repaired;
		assert.deepEqual(relocatedBuildFacts(a.producer.rows[i].builds[0]),relocatedBuildFacts(b.producer.rows[i].builds[0]),"source model or released archive differs");
		for(const [j,x] of a.application.installs[i].applications.entries())
		{
			const y=b.application.installs[i].applications[j];assert.equal(x.inner,y.inner);
			assert.deepEqual(x.resolution,y.resolution);assert.deepEqual(x.stages??x.observations,y.stages??y.observations);
		}
	}
	const ids=["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","signature"].map(site=>[profile,"proof",route,site].join("/")));
	for(const id of ids)assert.ok(!occupied.has(id),"already counted: "+id);return ids;
}
export const languageProofReceipts={
	python: "392171969e63bd8c7c5d472124b27e83c1440c7328114c338afb7af72e83102d"
	, ruby: "b797e3678a136c9b74f45a7de11bcaafdc8d547a3eb48a06d585e3906decad3b"
	, rust: "973eee3092e14360a7cf6007837fcc0c3df1426c8397d5a61ad812a5064ed9b9"
};
/**
 * Load the native language proof receipts and verify both author routes.
 *
 * @param bytes - Read the named receipt from the retained evidence.
 * @param existing - Public positions already verified by other receipts.
 */
export async function installedLanguageProof(bytes,existing)
{
	const seen=new Set(existing),ids=[];
	for(const [profile,pin] of Object.entries(languageProofReceipts))
	{
		const raw=await bytes("language-proof-"+profile+".json");assert.equal(sha256(raw),pin);
		const r=JSON.parse(raw);assert.equal(r.profile,profile);
		const cells=languageProofPositions(profile,r.releases,seen);assert.deepEqual(r.positions,cells);
		for(const k of cells)
		{seen.add(k);ids.push(k);}
	}
	return ids;
}
