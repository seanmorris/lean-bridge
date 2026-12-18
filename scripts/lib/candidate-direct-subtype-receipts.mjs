/** @file Validate the original producer logs, two relocated builds and fresh installations together. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {directSite,subtypeHosts,subtypePins} from "./candidate-direct-subtype.mjs";
import {checkDirectClients} from "./candidate-direct-subtype-replay.mjs";
import {perlSubtypeHosts,perlSubtypePins,perlSubtypeSettings} from "./candidate-perl-direct-subtype.mjs";
import {checkedPerlSubtypeTrial,perlDirectSubtypeOrigin,perlDirectSubtypeSpec} from "./candidate-perl-subtype-replay.mjs";

const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
const lanes={
	native: {
		scope: "installed-direct-subtype-inputs"
		, hosts: subtypeHosts
		, pins: subtypePins
		, origin: {run: 48383912466,job: 148589052425}
		, producer: "420b8e8df8f6afab48e2d05f979070f830cc4787"
		, log: "8c8033c7e174f520fd3e568083046ee58ca29fa21075bcd9c953500249d9a338"
		, comparison: "c8b30d5a4ef3602636e4560f5c5ec48639fe399cc7904659f884668e2e399d07"
		, builds: ["4e37a066854de7458936eb7f6cd691ffbbd45590a6c83b08787744b93d51c0b2","0fc3bada8232b77bdbdec9fbce812707281b1f39662b5e92c97f6607b7cda0b6"]
		, uploads: [[16326193145,206034566,"5ec61acc2755b93fd9ffe790fac02ee84565841d9b44835992f0b333fe27deaf"],[16327027566,206162179,"3c769c8270225aa3258cdb8be546dcd94b9098b9763c7ef7b353fbb5995810c1"]]}
	, perl: {
		scope: "installed-cpan-direct-subtype-inputs"
		, hosts: perlSubtypeHosts
		, pins: perlSubtypePins
		, origin: perlDirectSubtypeOrigin
		, producer: perlDirectSubtypeSpec.verifier
		, log: "65f3c10b17f31d44f2faf2ae5e922528876f52f19af3c62171556039de90a1e9"
		, comparison: "6d320a1c585894e419d237b6a18794bb47e1fe3a094de4ec154061b33c19e22b"
		, builds: ["babcd36fc266a4f7c9024e12cff4c18ebb528a874029631138caeae062006311","bfc1a125d44a2deb345d9f9757231c88ca3412a28a35b0c456ea39aefc6cc16f"]
		, uploads: [[16327128681,52155789,"ec3c36ee6ac0a70aef37f7ec96cfbb01456f8eab64525769da2d7a4de5d516bc"],[16325799207,52269171,"1b8c907222d6eaeb0fa76c251995e1fd319687150120803ce9fae1a2958d17c8"]]}
};
const digest=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Check the CPAN Subtype release and runtime packages.
 *
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 */
function checkPerlPackages(release,packages)
{
	const c=packages.component,r=packages.runtime;assert.deepEqual(release.contract,directSite);
	assert.deepEqual([c.name,c.version,r.name],["LeanBridge-StructuralSubtypes",perlSubtypeSettings.cpan.version,"LeanBridge-Runtime"]);
	assert.deepEqual(c.requires,[{ecosystem: "cpan",name: r.name,version: r.version}]);assert.deepEqual(r.requires,[]);
	assert.equal(c.runtime,r.runtime);assert.equal(c.bindingRuntime,r.bindingRuntime);
	for(const [k,p] of [["component",c],["runtime",r]])
	{
		const a=release.archives[k];assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.equal(a.sha256,p.archive);
		assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);[p.archive,p.files,p.manifest,p.runtime,p.bindingRuntime].forEach(digest);
	}
	digest(c.xs);digest(c.module);
}
/**
 * Verify the native Subtype packages against their release.
 *
 * @param release - Producer record for the selected release.
 * @param packages - Packages supplied to the installed application.
 */
function checkNativePackages(release,packages)
{
	assert.deepEqual([release.contract.declaration,release.contract.site],["StructuralSubtypes.scalar",directSite]);
	const targets=Object.values(subtypeHosts).map(h=>h.target).sort();for(const v of [packages,release.archives])assert.deepEqual(Object.keys(v).sort(),targets);
	for(const t of targets)
	{const p=packages[t],[a]=release.archives[t];assert.equal(release.archives[t].length,1);
		assert.equal(a.sha256,p.archive);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);digest(p.archive);digest(p.runtime);}
	assert.equal(new Set(targets.map(t=>packages[t].runtime)).size,1);
	const php=packages["php-native"].composer;assert.deepEqual([php.model,php.binding,php.tree,php.receipt],[release.model,release.binding,release.sourceTree,release.receipt]);
	const v=packages.cargo.vendor,d=release.contract.vendor;assert.deepEqual([v.archive,v.lock],[d.sha256,d.lockSha256]);assert.ok(v.packages>0&&v.files>v.packages);
	for(const x of [packages.cargo.api,packages.rubygems.api,php.api])digest(x);
}
/**
 * Identify the Subtype positions supported by the installed calls.
 *
 * @param r - Installation evidence for the selected release.
 * @param lane - Target-specific installation and verification settings.
 */
export function directSubtypeKeys(r,lane)
{
	const l=lanes[lane];assert.ok(l);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.producer,r.hosted,r.log,r.comparison],
		[1,l.scope,corpusCandidate,l.producer,{...l.origin,attempt: 1},l.log,l.comparison]);
	assert.deepEqual(Object.keys(r.records).sort(),routes);
	const inputs={client: {},bounds: {}},bounds={},groups={},keys=[],receipts=new Set(),originals=new Set();
	for(const [h,{caller,boundary}] of Object.entries(l.hosts))
	{
		const file=(dir,n)=>readFileSync(new URL("../../tests/fixtures/"+dir+"/"+n,import.meta.url));
		inputs.client[h]=file("structural-subtype-consumers",caller);inputs.bounds[h]=file("candidate-direct-subtype",boundary);bounds[h]=sha256(inputs.bounds[h]);
	}
	for(const [i,route] of routes.entries())
	{
		const {group,release,packages,upload,fresh,originals: clients}=r.records[route],[id,bytes,zip]=l.uploads[i];
		assert.deepEqual(upload,{id,bytes,digest: "sha256:"+zip});
		assert.deepEqual([group.route,group.verifier,group.candidate,hash(group.sources),group.bounds],[route,l.producer,corpusCandidate,l.pins.sources,bounds]);
		assert.equal(release.sourceTree,l.pins.trees[route]);[release.binding,release.model,release.receipt].forEach(digest);receipts.add(release.receipt);
		assert.deepEqual(Object.keys(clients).sort(),passes);assert.equal(group.trials.length,2);groups[route]=hash(group);
		if(lane==="perl")
		{
			checkPerlPackages(release,packages);assert.deepEqual(packages.interpreters,group.tools.executables);
		}else
		{
			checkNativePackages(release,packages);
			for(const k of ["dotnet","ruby","rustc","cargo"])assert.equal(group.tools[k],r.freshTools[k]);
		}
		for(const [j,pass] of [...passes,"fresh"].entries())
		{
			const observations=pass==="fresh"?fresh:clients[pass],t={route,pass,release,clients: lane==="perl"?{perl: observations}:observations};
			const trial=lane==="perl"?checkedPerlSubtypeTrial(t,route,pass,release,pass==="fresh"?{...packages,interpreters: r.interpreters}:packages,inputs)
				:{original: hash(t),semantic: hash({release,observations: checkDirectClients(route,observations,inputs,pass==="fresh"?r.freshTools:group.tools,packages)})};
			assert.equal(trial.semantic,l.builds[i]);if(pass!=="fresh")
			{assert.deepEqual(trial,group.trials[j]);originals.add(trial.original);}
		}
		for(const host of Object.keys(l.hosts))keys.push([host,"subtype",route,"parameter"].join("/"));
	}
	assert.deepEqual([hash(groups),originals.size,receipts.size],[l.comparison,4,2]);return keys;
}

const accepted={"native-direct-subtype": ["nativeDirectSubtype","06f9c782406b1b3326985670876947f79a0b2e1680d90df6c97dd736d5ddb29b"]
	, "perl-direct-subtype": ["perlDirectSubtype","bdb477554302968e7fb930f595729a7a227d9c88898bc9cf2d13cf5611e6b81b"]};
/**
 * Add the checked Subtype positions to the candidate inventory.
 *
 * @param exact - Installed observations indexed by matrix position.
 * @param ledger - Accepted candidate receipts and their digests.
 * @param read - Read a retained input by name.
 */
export function addDirectSubtypeCells(exact,ledger,read)
{
	const verification={
		nativeDirectSubtype: [48389529064,148609178403,16327441703,20402,"f9990e31d544b5410559a1de28619cfd824545abad48bdd24ffcc6d954bc50a7","0d5589e9a8bf73aad7b78ba4783c26715dd8f6b0326da1d67b866bae0ead28a3"]
		, perlDirectSubtype: [48389530432,148609182919,16329910171,12356,"c74a870d6cb795ec6317c6e76d28ab273584075ac3a9d000a3d3a9ab48b14d03","72d4c48eb7f143c80508da38ab7acb04a2639852b9aba38ea052bf169eda9c98"]
	};
	for(const [key,[run,job,artifact,bytes,zip,log]] of Object.entries(verification))
	{
		if(ledger[key])assert.deepEqual(ledger[key].verification,{run,job,artifact,bytes,zip: "sha256:"+zip,log});
	}
	return addPinnedSuiteCells(exact,ledger,read,{accepted,prefix: "",keys: (r,name)=>directSubtypeKeys(r,name.split("-")[0])});
}
