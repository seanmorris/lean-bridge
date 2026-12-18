/** @file Reconcile two independent builds and public installs of each recursive C# archive. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {aliasPositions} from "./candidate-nested-alias.mjs";
import {nugetRecursiveRoutes} from "./candidate-dotnet-recursive.mjs";
import {repairedRecursiveNugetOrigin} from "./candidate-dotnet-recursive-replay.mjs";
import {checkRecursiveNugetCapture,checkRecursiveNugetInputs,recursiveNugetControl} from "./repaired-nuget-recursive-builds.mjs";
import {recursiveNugetImage} from "./repaired-nuget-recursive-install.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const sum=o=>sha256(canonicalJson(o)),digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const origin={log: "2b2ca0044281b3e09da660854243d2863a078d44472b718ef9a95cebe183867a"
	, "ordinary-source": {upload: 16649232004,bytes: 52888211,digest: "sha256:c51df7f74326dd6a1480524aabd838fef73ddb6e57a606bf62b06ebe7aad9637"}
	, "reviewed-ir": {upload: 16649581398,bytes: 53651170,digest: "sha256:acc0d8c0a04cd048ad0f6a7b3f4129717443d4254e479d76fb993618432a2e6e"}};
/**
 * Match both recursive NuGet builds to the independently restored assemblies.
 *
 * @param r - Receipt for the repaired release.
 * @param existing - Positions already credited by other release receipts.
 */
export async function qualifyRepairedRecursiveNuget(r,existing)
{
	const raw=await readFile(new URL("../../docs/evidence/package-repair-f3376a0/nuget-recursive-install-control.json",import.meta.url));
	assert.equal(sha256(raw),"7164b4f2babdfb1d147319cdb5ab84a04eddfb159bd47d4fbadc5101e13c6a03");const control=JSON.parse(raw);
	const old=await recursiveNugetControl(),{verifier,run,job}=repairedRecursiveNugetOrigin;
	assert.deepEqual([r.scope,r.schemaVersion,r.candidate,r.verifier,r.run,r.job,r.attempt,r.conclusion,r.log],
		["repaired-installed-nuget-recursive",1,workshopPackageProduct,verifier,run,job,1,"success",origin.log]);digest(r.log);
	const {installs: historical,scope,...original}=control;assert.equal(scope,"historical-installer-control-nuget-recursive");
	assert.deepEqual({...original,scope: old.scope},old);for(const a of [historical,r.installs,r.routes])assert.deepEqual(a.map(x=>x.route),nugetRecursiveRoutes);
	assert.equal(r.tools.sdk,"8.0.424");digest(r.tools.dotnet);const roots=new Set(),ids=[];
	for(const [i,row] of r.routes.entries())
	{
		const {route,facts,package: pkg,inputs,builds,trials,upload,bytes,digest: archive}=row;
		assert.deepEqual([facts,pkg],[old.routes[i].facts,old.routes[i].package]);
		assert.deepEqual({upload,bytes,digest: archive},origin[route]);assert.notEqual(upload,old.routes[i].upload);
		assert.deepEqual([row.tree,pkg.archive,pkg.manifest,pkg.api],[facts.tree,facts.archive,facts.inner,{"lib/net8.0/LeanBridge.Structured.dll": facts.assembly}]);
		assert.deepEqual(Object.entries(facts.libraries).filter(([k])=>k.includes("/libcomponent_")).map(([,v])=>v),[pkg.component]);digest(pkg.fileSet);
		checkRecursiveNugetInputs(inputs);assert.equal(sum(inputs),r.inputs);assert.deepEqual(builds.map(b=>b.pass),["first","second"]);
		for(const b of builds)
		{digest(b.report);checkRecursiveNugetCapture(b.capture,route,facts,pkg.runtime,old.routes[i],roots);}
		assert.deepEqual(trials,builds.map(b=>sum({route,pass: b.pass,report: b.report,facts,capture: b.capture})));
		assert.equal(row.comparison,sum({candidate: r.candidate,verifier,route,inputs,tools: r.tools,trials,facts}));
		const local=r.installs[i].run,prior=historical[i].run;
		assert.deepEqual([local.image,local.sdk,local.version,local.archive,local.api,local.runtime,local.native],
			[recursiveNugetImage,"8.0.424","8.0.30",facts.archive,facts.assembly,pkg.runtime,facts.libraries]);
		assert.deepEqual(local.callers,prior.callers);assert.deepEqual([local.callers.public,local.callers.values],[facts.sites.public,facts.sites.values]);
		assert.deepEqual(local.observations,prior.observations);const {first: installed,relocated}=local.observations;assert.deepEqual(installed,relocated);
		assert.deepEqual(installed.slice(0,2),[{mode: "public",checks: 15},{mode: "cold",checks: 5}]);assert.equal(installed.length,3);assert.equal(installed[2].checks,274237);
		const {archiveSha512,...graph}=local.resolved,{archiveSha512: oldArchive,...oldGraph}=prior.resolved;
		assert.deepEqual(graph,oldGraph);assert.equal(graph.resolved,"Lean.Structured/1.0.0");assert.match(archiveSha512,/^[a-zA-Z0-9+/]{86}==$/u);
		if(facts.archive===old.routes[i].facts.archive)assert.equal(archiveSha512,oldArchive);
		for(const [shape,positions] of [["recursive",facts.sites.contract.recursive],["alias",aliasPositions]])
			for(const p of positions)ids.push(["dotnet",shape,route,p].join("/"));
	}
	const [a,b]=r.routes;for(const k of ["tree","upload","digest","comparison"])assert.notEqual(a[k],b[k]);
	for(const k of ["archive","receipt","model","binding","assembly"])assert.notEqual(a.facts[k],b.facts[k]);
	assert.equal(a.package.runtime,b.package.runtime);assert.equal(roots.size,8);assert.equal(new Set(ids).size,12);
	for(const k of ids)assert.ok(!existing.has(k),k);return ids;
}
