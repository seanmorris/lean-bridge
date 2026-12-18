/** @file Credit only installed collection fields witnessed on both original and repaired package builds. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {pythonTypingWheels} from "../../tests/helpers/python-wheel-install.mjs";
import {installedFieldPositions} from "./candidate-installed-fields-cells.mjs";
import {successorInstalledFieldLane} from "./candidate-installed-fields-origin.mjs";
import {checkCollectionInputs} from "./repaired-collection-inputs.mjs";
import {collectionReceiptPins,successorCollectionPositions} from "./successor-collection-receipts.mjs";
const controlsFor={
	dotnet: "897ac91e9bfb9b2fee3a30edec6391767f12873872371f20b41b3bd6fc15ee1f"
	, rust: "4bd6a62de83dbe414dc0443c7b12a02faa89fb6ca68a9267dc697f02e26c2095"
	, ruby: "2629ebabc94bee314e7beb215ebb4434c16c9168253923792e59790be12eff1e"
	, python: "ecf5a0cff939235652d44822335b023c2b6b0e29e5fc1c51e3ba81dd0aa21dd0"
};
const checkControl=(host,previous,controls)=>{
	const old=JSON.parse(previous),control=JSON.parse(controls),parent=sha256(previous);
	assert.equal(parent,collectionReceiptPins[host][0]);const expected=successorCollectionPositions(host,old);
	assert.equal(sha256(controls),controlsFor[host]);assert.deepEqual([control.scope,control.parent,control.product,control.named.length],["historical-collection-"+host+"-installs",parent,old.product,2]);
	return {old,control,expected};
};
const checkCollectionRoutes=(host,previous,controls,r,h,check)=>{
	const {old,control,expected}=checkControl(host,previous,controls),lane=successorInstalledFieldLane(host,h.run,h.job,true);
	assert.deepEqual([r.scope,r.suite,r.product,r.verifier],["repaired-collection-fields-replay",lane.only,lane.artifactProduct,lane.verifier]);
	assert.deepEqual(r.hosted,{...h,attempt: 1,conclusion: "success"});
	const ids=installedFieldPositions(r,host);assert.deepEqual(ids,expected);assert.equal(r.named.length,2);
	assert.equal(r.inputs,checkCollectionInputs(host,{test: r.test,caller: r.caller,trees: r.routes.map(x=>x.sourceTree)}));
	for(const [i,row] of r.routes.entries())
	{
		for(const k of ["archive","path","host","sourceTree","binding","runtime","facade","inner","fileSet","fields","calls"])assert.deepEqual(row[k],old.routes[i][k],k);
		check(row,r.named[i],control.named[i]);
	}
	return ids;
};

/**
 * Compare the exact compiler inputs and completed host outcomes while admitting only the known overlap.
 *
 * @param previous - Approved earlier release receipt.
 * @param controls - Independent stock package-manager installs of those earlier archives.
 * @param r - Original repaired upload and newly installed clients.
 * @param existing - Positions already covered on the repaired product.
 */
export function repairedDotnetCollectionPositions(previous,controls,r,existing)
{
	const h={run: 49001773476,job: 150719971800,upload: 16627994612,bytes: 105750989,digest: "sha256:b11e06bc0a6db4e560dba11cab0f2c8d84f0b8999f6551c2b7fe62a2ca8df896"};
	const ids=checkCollectionRoutes("dotnet",previous,controls,r,h,(row,named,before)=>{
		const {deployed,...facts}=named,{deployed: compiledBefore,...earlier}=before;
		assert.match(deployed,/^[0-9a-f]{64}$/u);assert.match(compiledBefore,/^[0-9a-f]{64}$/u);
		assert.deepEqual(facts,earlier);assert.deepEqual([facts.archive,facts.inner,facts.caller],[row.archive.sha256,row.inner,r.caller]);
		const [c]=row.calls,output=["collections-dotnet-ok",c.checks,c.calls,c.rejected].join(":");
		assert.deepEqual([facts.installed,facts.relocated,facts.sdk,facts.version],[output,output,"8.0.424",c.version]);
		assert.deepEqual(facts.resolved.requested,{"Lean.Collections": "[1.0.0, 1.0.0]"});assert.equal(facts.resolved.resolved,"Lean.Collections/1.0.0");
	});
	assert.deepEqual(ids.filter(id=>existing.has(id)),["dotnet/array/ordinary-source/field","dotnet/array/reviewed-ir/field"]);
	return ids.filter(id=>!existing.has(id));
}

/**
 * Check a source-free Cargo client with one explicit registry dependency and the documentation example.
 *
 * @param row - Authenticated hosted collection route.
 * @param named - Newly resolved and executed application.
 * @param before - Independently resolved control using the earlier package.
 */
export function checkNamedCollectionCargo(row,named,before)
{
	const {executables,...facts}=named,{executables: former,...prior}=before;
	for(const bins of [executables,former])
	{
		assert.deepEqual(Object.keys(bins).sort(),["bounds","consumer"]);
		for(const v of Object.values(bins))assert.match(v,/^[a-f0-9]{64}$/u);
	}
	assert.deepEqual(facts,prior);const [c]=row.calls,output=["collections-rust-ok",c.checks,c.calls,c.rejected].join(":")+"\n";
	assert.deepEqual([facts.archive,facts.inner,facts.source,facts.rustc,facts.sourceRemoved],[row.archive.sha256,row.inner,c.source,c.version,true]);
	assert.deepEqual(facts.observations,[false,true].map(relocated=>({relocated,outputs: [output,"[1, 2, 3]\n42\n"]})));
	assert.deepEqual(facts.resolution.requested,["collections-api=1.0.0"]);assert.equal(facts.resolution.source,"registry+https://github.com/rust-lang/crates.io-index");
	assert.equal(facts.resolution.selected["collections-api-1.0.0"],facts.archive);
}

/**
 * Count only the Rust fields beyond the two previous array observations.
 *
 * @param previous - Earlier authenticated collection receipt.
 * @param controls - Independent named installs from the earlier archives.
 * @param r - Repaired Cargo upload with independent named installs.
 * @param existing - Previously qualified positions on this product.
 */
export function repairedRustCollectionPositions(previous,controls,r,existing)
{
	const h={run: 49002523842,job: 150722383406,upload: 16628633247,bytes: 110920129,digest: "sha256:6826e7924525d089674f1b7d7eec7c0b3dd9bcaadaf4d8d1d822c4c2dba145bb"};
	const ids=checkCollectionRoutes("rust",previous,controls,r,h,checkNamedCollectionCargo);
	assert.deepEqual(ids.filter(id=>existing.has(id)),["rust/array/ordinary-source/field","rust/array/reviewed-ir/field"]);
	return ids.filter(id=>!existing.has(id));
}

/**
 * Verify each named pip/gem resolution, both relocation observations and every interpreter floor.
 *
 * @param row - Corresponding original collection route.
 * @param trials - Fresh installs of the rebuilt component.
 * @param before - Rehearsal against the previous product's exact release archives.
 */
export function checkNamedScriptedCollections(row,trials,before)
{
	assert.deepEqual(trials,before);const py=row.host==="python";assert.ok(py||row.host==="ruby");
	assert.equal(trials.length,py?3:1);
	for(const [i,t] of trials.entries())
	{
		const c=row.calls[i],g=t.resolution,version=py?(i===2?"3.12.16":"3.11.18"):"3.3.12";
		assert.deepEqual([t.archive,t.caller,t.version],[row.archive.sha256,c.source,version]);assert.match(t.interpreter,/^[a-f0-9]{64}$/u);
		const [one,two]=t.stages;assert.equal(t.stages.length,2);assert.match(one.observation,/^[a-f0-9]{64}$/u);
		assert.deepEqual([one.relocated,one.inner],[false,row.inner]);assert.deepEqual(two,{...one,relocated: true});
		if(py)
		{
			const dep=i===0?"4.6.0":"4.16.0";
			assert.deepEqual(g.requested,["collections-api==1.0.0"]);assert.deepEqual(g.selected,[{name: "collections-api",version: "1.0.0",file: basename(row.archive.path),sha256: t.archive,requested: true},...i===2?[]:[{name: "typing-extensions",version: dep,file: "typing_extensions-"+dep+"-py3-none-any.whl",sha256: pythonTypingWheels[dep],requested: false}]]);
			assert.equal(t.tool,"Python "+c.version);assert.deepEqual(t.requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);
		}
		else
		{
			assert.ok(t.tool.startsWith("ruby 3.3.12 "));assert.deepEqual(g.requested,["collections-api=1.0.0"]);
			assert.deepEqual([g.selected,g.version,g.file,g.archive,g.manager],["collections-api","1.0.0",basename(row.archive.path),t.archive,"gem"]);
		}
	}
	if(py)
	{
		assert.equal(trials[0].interpreter,trials[1].interpreter);assert.notEqual(trials[0].interpreter,trials[2].interpreter);
		assert.equal(new Set(trials.map(t=>t.stages[0].observation)).size,1);
	}
}

const scriptedUploads={
	ruby: {run: 49003388604,job: 150725174503,upload: 16628897964,bytes: 103110600,digest: "sha256:3610fd1fd5cb8044c54ae08caa0b9362eb3cca88a4b8ff8a4efb94dbce303733"}
	, python: {run: 49003981595,job: 150727085929,upload: 16629424134,bytes: 105780978,digest: "sha256:0920eba351bc481cc1200365651324d81803081fc23d041b92715c2594dd6b68"}
};
/**
 * Remove only fields already witnessed by the paired scripting oracles or array callers.
 *
 * @param host - Ecosystem with its own approved repaired upload.
 * @param previous - Authenticated earlier collections receipt.
 * @param controls - Named install controls for the same host and both earlier routes.
 * @param r - Repaired original upload with new install and relocation observations.
 * @param existing - Cases already verified on the repaired product.
 */
export function repairedScriptedCollectionPositions(host,previous,controls,r,existing)
{
	assert.ok(Object.hasOwn(scriptedUploads,host));
	const ids=checkCollectionRoutes(host,previous,controls,r,scriptedUploads[host],checkNamedScriptedCollections);
	const covered=["array","bool","int","nat","string"].flatMap(t=>["ordinary-source","reviewed-ir"].map(p=>[host,t,p,"field"].join("/"))).sort();
	assert.deepEqual(ids.filter(id=>existing.has(id)).sort(),covered);
	return ids.filter(id=>!existing.has(id));
}
