/** @file Stock applications supplement the producer's applications; an original-only control never advances the repaired ledger. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {envelopeReceiptHash,envelopeReceiptKeys} from "./candidate-envelope-receipts.mjs";
import {checkEnvelopeClients,compareEnvelopePasses} from "./candidate-envelope-replay.mjs";
import {strictFinPhp} from "./candidate-php-direct-fin.mjs";
import {envelopeCaller,envelopeHosts,envelopePair,envelopePins} from "./candidate-recursive-envelope.mjs";
import {repairedEnvelopeOrigin} from "./stock-recursive-envelope-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const stockEnvelopeRoutes=["ordinary-source","reviewed-ir"];
export const stockEnvelopeControlPin="a07921272925261bdde6e7fdbb2fa537127a0057b398e3e294e0ab02ba72ff6a";
export const stockEnvelopeRepairPin="e919c943eb8c4121d36a76c23180b605998a0db85cd3eb3fbed5c8c00c336f3a";
const hash=v=>sha256(canonicalJson(v));
const configs=["f955d274d2ca51d02d31efd1a4fee73c646a03739a662d9449a048f38b585dcf","af5ed77723694432b6d99d315a524c0555fdcb4168a54b383a7160c1cc498674"];
const nativeImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
const phpImage="sha256:1cff38a0bd745acc90176ba40549ef3523855a60a374a9bbabd6af8ed7fd7df3";
const dotnetHost="c61ff7f8665688b95ad0f34e780daaa67b978d26115b82797c07ea6044c566ed";
// SHA-512 computed directly on second-handoff/archives/Lean.Recursive.1.0.0.nupkg from each authenticated ZIP.
const locks=["+vG6Y0l7eqTe7dGBvtRQme04Fl7uH9APhJ2rqyZYQ4KAzbTiHBRc8ZtWzVhh8Dx/hxftiiCpHS1lqh5+WjmB0w=="
	, "o+bQ9XqYWeasAI4lTUNwKlzDh7HH5wq9RlAz6mB0oUQsRzZj5koxEiNukgeUpzVAw83wlUEYZkYWFsEn+ZtR8A=="];
const read=(folder,file)=>readFileSync(new URL("../../"+folder+"/"+file,import.meta.url));
const keys=(object,names)=>assert.deepEqual(Object.keys(object).sort(),[...names].sort());
/**
 * Load the original recursive envelope caller inputs.
 */
function callerInputs()
{
	const inputs={client: {},bounds: {}};
	for(const [host,{app,bound}] of Object.entries(envelopeHosts))
	{
		inputs.client[host]=read("tests/fixtures/structured-types",app);
		inputs.bounds[host]=read("tests/fixtures/candidate-recursive-envelope",bound);
	}
	return inputs;
}

/**
 * Cross-check independently resolved hosts against the exact package bytes and producer outputs.
 *
 * @param r - Installation evidence for the selected release.
 * @param inputs - Pinned source files and tool inputs.
 * @param archiveSha512 - Expected SHA-512 digest of the installed archive.
 */
export function checkEnvelopeStockClients(r,inputs,archiveSha512)
{
	const {route,stock,observed,packages}=r,nuget=packages.nuget,php=packages["php-native"].composer,lib="lib/net8.0/LeanBridge.Recursive.dll";
	const native=Object.fromEntries(Object.entries(php.libs).map(([p,v])=>["runtimes/linux-x64/native/"+basename(p),v]));
	const direct={"lean-bridge/recursive": "1.0.0"},tools=r.group.tools.php;
	assert.match(archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);assert.equal(r.phpImage,phpImage);keys(stock,["dotnet","php-native"]);
	for(const host of Object.keys(stock))
	{
		const calls=stock[host],outputs=[];keys(calls,["original","boundary"]);
		for(const [i,kind] of ["original","boundary"].entries())
		{
			const caller=i?inputs.bounds[host]:envelopeCaller(host,inputs.client[host],route);
			const c=calls[kind],stdout=observed[host].outputs[i][0];assert.equal(sha256(caller),observed[host].callers[i]);
			if(host==="dotnet")
			{
				const repaired=r.product===workshopPackageProduct;
				if(repaired)checkEnvelopeDeployment(c);
				assert.deepEqual(c,{
					caller: sha256(caller)
					, archive: nuget.archive
					, api: nuget.api[lib]
					, files: nuget.fileSet
					, receipt: nuget.manifest
					, image: nativeImage
					, native
					, runtime: nuget.runtime
					, host: dotnetHost
					, version: "8.0.30"
					, sdk: {version: "8.0.424",allowPrerelease: false,rollForward: "disable"}
					, resolved: {archiveSha512,compile: lib,runtime: lib,feed: "prepared-only",requested: {"Lean.Recursive": "[1.0.0, 1.0.0]"},resolved: "Lean.Recursive/1.0.0"}
					, deployed: c.deployed
					, ...repaired?{deployment: c.deployment}:{}
					, first: stdout,relocated: stdout});
				assert.match(c.deployed,/^[a-f0-9]{64}$/u);outputs.push([c.first,c.relocated]);
			}else
			{
				const observation={api: php.api,component: nuget.component,stdout},pair={strict: observation,weak: observation};
				assert.deepEqual(c,{
					direct
					, resolved: {"brick/math": "1.0.0",...direct}
					, php: tools.version
					, phpSha256: tools.php
					, composerSha256: tools.composer
					, sources: {weak: sha256(caller),strict: sha256(strictFinPhp(caller))}
					, observations: {installed: pair,relocated: pair}});
				outputs.push([c.observations.installed.weak.stdout,c.observations.relocated.weak.stdout]);
			}
		}
		assert.equal(envelopePair(host,outputs),observed[host].checks);
	}
	assert.notEqual(stock.dotnet.original.deployed,stock.dotnet.boundary.deployed);
}

/**
 * Consumer.dll and its PDB are local build outputs, not files published in the nupkg.
 *
 * @param c - Recorded application or producer evidence.
 */
export function checkEnvelopeDeployment(c)
{
	const generated=["Consumer.deps.json","Consumer.dll","Consumer.pdb","Consumer.runtimeconfig.json"];
	const dll="LeanBridge.Recursive.dll",xml="LeanBridge.Recursive.xml",files=c.deployment;
	const supplied={...c.native,[dll]: {bytes: 172544,sha256: c.api}};
	// .NET may also copy the package's XML documentation; its original bytes match both author archives.
	if(Object.hasOwn(files,xml))supplied[xml]={bytes: 14483,sha256: "130a5b6502dab57caaeeec6d42087f4678e477986cc0a69493b337ea06f266ae"};
	keys(files,[...generated,...Object.keys(supplied)]);
	for(const [path,identity] of Object.entries(supplied))assert.deepEqual(files[path],identity,path);
	for(const path of generated)
	{const f=files[path];keys(f,["bytes","sha256"]);assert.ok(Number.isSafeInteger(f.bytes)&&f.bytes>0);assert.match(f.sha256,/^[a-f0-9]{64}$/u);}
	assert.equal(hash(files),c.deployed);
}

/**
 * Check the original envelope installation controls.
 *
 * @param records - Build records for the independent runs.
 */
export function checkStockEnvelopeControls(records)
{
	const bytes=read("docs/evidence/candidate-226b7fe8","recursive-envelope.json");assert.equal(sha256(bytes),envelopeReceiptHash);
	const old=JSON.parse(bytes),sites=envelopeReceiptKeys(old),inputs=callerInputs();
	assert.deepEqual(records.map(r=>r.route),stockEnvelopeRoutes);
	for(const [i,r] of records.entries())
	{
		const route=r.route,prior=old.records[route];
		const {scope,product,verifier,hosted,log,comparison,control,group,release,packages,upload,captures,observed}=r;
		assert.deepEqual([scope,product,verifier,hosted,log,comparison,control,group,release,packages,upload,captures],
			["stock-installed-recursive-envelope",corpusCandidate,old.producer,old.hosted,old.log,old.comparison,envelopeReceiptHash,prior.group,prior.release,prior.packages,prior.upload,[]]);
		const trials=["first","second"].map(pass=>{
			const clients=prior.originals[pass],observations=checkEnvelopeClients(route,clients,inputs,group.tools,packages);
			assert.deepEqual(observed,observations);return {trial: {route,pass,release,clients},observations};
		});
		compareEnvelopePasses(group,prior.group.trials.map(t=>t.semantic),trials);
		checkEnvelopeStockClients(r,inputs,locks[i]);
	}
	return sites;
}

/**
 * Validate the recorded compiler call, not merely matching archive hashes reported twice.
 *
 * @param r - Installation evidence for the selected release.
 * @param pass - First or second isolated build.
 * @param c - Recorded application or producer evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkStockEnvelopeCapture(r,pass,c,roots)
{
	const {product,route,release: v,packages}=r,i=stockEnvelopeRoutes.indexOf(route);
	assert.ok(i>=0);assert.equal(product,workshopPackageProduct);assert.ok(["first","second"].includes(pass));
	assert.deepEqual(c,{
		product
		, route
		, pass
		, tree: envelopePins.trees[route]
		, author: c.author
		, output: c.output
		, cache: {policy: "off",directory: null}
		, targets: ["nuget","php-native"]
		, config: configs[i]
		, binding: v.binding
		, model: v.model
		, review: i?envelopePins.review:null
		, runtime: packages.nuget.runtime
		, receipt: v.receipt
		, archives: v.archives});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[0-9a-f]{64}$/u);assert.ok(!roots.has(id),"reused author or build output");roots.add(id);}
}

/**
 * The origin comes from the authenticated green run or its independently pinned archive of that run.
 *
 * @param control - Original installation results used as the comparison baseline.
 * @param records - Build records for the independent runs.
 * @param origin - Verified producer and upload identities.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export function qualifyStockEnvelope(control,records,origin,occupied)
{
	assert.equal(hash(control),stockEnvelopeControlPin);const sites=checkStockEnvelopeControls(control.records);assert.deepEqual(control.sites,sites);
	assert.equal(hash(origin),"1594cf41e85752b524bd45d1ea72522a075e3371da622fd97c7b72e74ea31ad9","unrecognized repaired uploads or job log");
	const {verifier,run,job}=repairedEnvelopeOrigin;assert.deepEqual(origin.hosted,{run,job,attempt: 1});
	for(const key of ["uploads","builds"])keys(origin[key],stockEnvelopeRoutes);
	assert.deepEqual(records.map(r=>r.route),stockEnvelopeRoutes);
	const inputs=callerInputs(),roots=new Set(),uploads=new Set(),groups={};
	for(const [i,r] of records.entries())
	{
		const prior=control.records[i],{route,group,release,packages}=r;
		assert.deepEqual([r.scope,r.product,r.verifier,r.control,r.hosted,r.upload,r.log,r.comparison],[prior.scope,workshopPackageProduct,verifier,envelopeReceiptHash,origin.hosted,origin.uploads[route],origin.log,origin.comparison]);
		assert.match(r.log,/^[a-f0-9]{64}$/u);assert.notEqual(r.log,prior.log);
		assert.match(r.upload.digest,/^sha256:[a-f0-9]{64}$/u);assert.ok(Number.isSafeInteger(r.upload.bytes)&&r.upload.bytes>0&&r.upload.bytes<=(300<<20));
		assert.ok(Number.isSafeInteger(r.upload.id)&&r.upload.id>0&&r.upload.id!==prior.upload.id);uploads.add(r.upload.id);
		// The packaging repair was not a change to the recursive field, ABI, runtime or either application.
		assert.deepEqual([release,packages,r.observed,r.phpImage],[prior.release,prior.packages,prior.observed,prior.phpImage]);
		assert.deepEqual([group.route,group.verifier,group.candidate,group.bounds,group.tools,hash(group.sources)],
			[route,verifier,workshopPackageProduct,prior.group.bounds,prior.group.tools,envelopePins.repairedSources]);
		keys(r.originals,["first","second"]);assert.equal(r.captures.length,2);
		const trials=["first","second"].map((pass,j)=>{
			const capture=r.captures[j];checkStockEnvelopeCapture(r,pass,capture,roots);
			const clients=r.originals[pass],observations=checkEnvelopeClients(route,clients,inputs,group.tools,packages);
			assert.deepEqual(r.observed,observations);return {trial: {route,pass,release,clients,capture},observations};
		});
		compareEnvelopePasses(group,origin.builds[route],trials);groups[route]=hash(group);
		checkEnvelopeStockClients(r,inputs,locks[i]);
		assert.deepEqual(r.stock["php-native"],prior.stock["php-native"]);
		for(const kind of ["original","boundary"])
		{
			// Independent builds of the *application* have different deployment hashes even in the historical producer's two trials.
			// The runtime-only guest checks its complete inventory before and after moving; compare every distributed library above.
			const {deployment,deployed,...current}=r.stock.dotnet[kind],{deployed: priorDeployment,...previous}=prior.stock.dotnet[kind];
			assert.equal(hash(deployment),deployed);assert.match(priorDeployment,/^[a-f0-9]{64}$/u);assert.deepEqual(current,previous);
		}
	}
	assert.equal(hash(groups),origin.comparison);assert.equal(roots.size,8);assert.equal(uploads.size,2);assert.equal(new Set(sites).size,4);
	for(const id of sites)assert.ok(!occupied.has(id),"recursive field already credited: "+id);return sites;
}
/**
 * Read the stock envelope receipts and reject duplicate coverage.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param occupied - Matrix positions already credited by another receipt.
 */
export async function installedStockEnvelope(bytes,occupied)
{
	const fresh=await bytes("recursive-envelope-stock-installs.json");assert.equal(sha256(fresh),stockEnvelopeRepairPin);
	const r=JSON.parse(fresh);assert.equal(r.scope,"stock-recursive-envelope-installs");assert.equal(canonicalJson(r),fresh.toString());
	const c=JSON.parse(await bytes("recursive-envelope-stock-controls.json")),ids=qualifyStockEnvelope(c,r.records,r.origin,occupied);
	assert.deepEqual(r.sites,ids);return ids;
}
