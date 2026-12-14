/** @file Requalify complete three-package stock host-field installations and actual providers without granting peer/ABI repetitions extra coverage. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlPairContracts} from "./stock-perl-pair.mjs";
import {perlPairOpenedPins} from "./repaired-perl-pair.mjs";
import {checkPairInstall} from "./candidate-perl-pair-replay.mjs";
import {pairRoles} from "./candidate-perl-pair-client.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {stockPerlCheckedInterpreters} from "./stock-perl-checked-program.mjs";
import {checkCpanPairResolution} from "./stock-cpan-pair-resolver.mjs";
import {checkPerlPairProviders} from "./stock-perl-pair-providers.mjs";
import {perlOwnerAppImage,cpanResolverToolPins} from "./repaired-perl-owned-installs.mjs";
const hash=v=>sha256(canonicalJson(v));
export const stockPerlPairObserver="8b25a9aecd1086bb513b1488b3c8beb774f20defc2f7af10e8dab7e5d4569957";
/** Authenticate all unchanged original applications and both observation-only programs by their actual source bytes. */
export function stockPerlPairCallers()
{
	const c=perlPairContracts(),files={"installed.pl": ["perl-host-record/installed.pl","tests/fixtures/perl-host-record/installed.pl"],"failures.pl": ["perl-host-record/failures.pl","tests/fixtures/perl-host-record/failures.pl"],"installed-origin.pl": ["candidate-perl-pair/installed-origin.pl","verifier:installed-origin.pl"],"ObservePackages.pm": ["candidate-perl-pair/ObservePackages.pm",null]};return Object.fromEntries(Object.entries(files).map(([name,[path,key]])=>{
		const raw=readFileSync(new URL("../../tests/fixtures/"+path,import.meta.url)),sha=sha256(raw);assert.equal(sha,key?c.sourceFiles[key]:stockPerlPairObserver);return [name,sha];
	}));
}
/**
 * Permit only three traced payloads/receipts and normal stock cpanm bookkeeping, never extra adapters.
 *
 * @param files - Complete actual installed byte inventory.
 * @param traces - Actual runtime trace and independently attributed sealed host-component traces.
 * @param packages - All three original authenticated archive manifests and loader templates.
 */
export function checkStockPerlPairInventory(files,traces,packages)
{
	const expected=new Set(),bases=new Set();for(const role of pairRoles)
	{
		const m=packages[role].manifest,name=m.module.replaceAll("::","/"),suffix=name+"/install-receipt.json",receipts=Object.keys(files).filter(p=>p.endsWith("/"+suffix));assert.equal(receipts.length,1);const base=receipts[0].slice(0,-suffix.length);assert.ok(base.startsWith("lib/perl5/"));bases.add(base);expected.add(receipts[0]);for(const f of traces[role].trace.files)expected.add(base+f.path);expected.add(base+"auto/"+name+"/.packlist");for(const file of ["MYMETA.json","install.json"])expected.add(base+".meta/"+m.distribution+"-"+m.version+"/"+file);
	}assert.equal(bases.size,1);for(const base of bases)expected.add(base+"perllocal.pod");assert.deepEqual(Object.keys(files).sort(),[...expected].sort());for(const v of Object.values(files))
	{assert.ok(Number.isSafeInteger(v.bytes)&&v.bytes>=0);assert.match(v.sha256,/^[a-f0-9]{64}$/u);if(v.bytes===0)assert.equal(v.sha256,sha256(Buffer.alloc(0)));}
}
/**
 * Preserve exact primary/peer receipts and a single shared runtime package; users request only their two components.
 *
 * @param primary - Actual source-specific Gauge package set.
 * @param peer - Actual independently compiled Inspector package set.
 */
export function stockPerlPairPackages(primary,peer)
{
	const one=(r,role)=>{assert.equal(r.packages.length,2);const matches=r.packages.filter(p=>p.role===role);assert.equal(matches.length,1);return matches[0];};assert.deepEqual(one(primary,"runtime"),one(peer,"runtime"));return [one(primary,"component"),one(peer,"component"),one(primary,"runtime")];
}
/**
 * Independently qualify every raw ABI/mode trace, unchanged caller/import order, actual provider and physical relocation.
 *
 * @param r - Complete real four-interpreter stock receipt.
 * @param primary - Independently reopened actual Gauge archives.
 * @param peer - Independently reopened actual Inspector archives.
 * @param product - Immutable original or repaired compiler checkout used for SDK trace routines.
 * @param route - Ordinary or independently reviewed Gauge author.
 */
export function checkStockPerlPairReceipt(r,primary,peer,product,route)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.ok(["ordinary-source","reviewed-ir"].includes(route));const c=perlPairContracts(),fact=c.facts[route],other=c.facts.peer,callers=stockPerlPairCallers();assert.deepEqual({...r,executions: undefined,templates: undefined},{schemaVersion: 1,product,route,scope: "independent-cpan-host-field-installations",image: perlOwnerAppImage,opened: {primary: perlPairOpenedPins[route],peer: perlPairOpenedPins.peer},receipts: {primary: fact.receipt,peer: other.receipt},callers,executions: undefined,templates: undefined});assert.deepEqual([hash(primary),hash(peer)],[r.opened.primary,r.opened.peer]);assert.deepEqual(Object.keys(r.templates).sort(),["Gauge","Inspector"]);const packs={Runtime: {archive: fact.packs.runtime.archive,manifest: primary.roles.runtime.manifest},Gauge: {archive: fact.packs.component.archive,manifest: primary.roles.component.manifest,loader: Buffer.from(r.templates.Gauge)},Inspector: {archive: other.packs.component.archive,manifest: peer.roles.component.manifest,loader: Buffer.from(r.templates.Inspector)}};for(const role of ["Gauge","Inspector"])assert.equal(sha256(packs[role].loader),packs[role].manifest.files["lib/LeanBridge/"+role+".pm"]);const packages=pairRoles.map(role=>{
		const p=role==="Inspector"?other.packs.component:role==="Gauge"?fact.packs.component:fact.packs.runtime;return {target: "cpan",ecosystem: "cpan",profile: "native-perl-host-v1",role: role==="Runtime"?"runtime":"component",name: p.name,version: p.version,runtimeIdentity: p.native,requires: role==="Runtime"?[]:[{ecosystem: "cpan",name: fact.packs.runtime.name,version: fact.packs.runtime.version}],artifacts: [p.artifact]};
	}),clients=Object.fromEntries(Object.entries(callers).map(([name,sha])=>[name,sha]));assert.deepEqual(r.executions.map(e=>e.abi),perlProofConfigs);for(const [i,e]of r.executions.entries())
	{
		const abi=perlProofConfigs[i];assert.deepEqual([e.route,e.receipts,e.tools,e.callers],[route,r.receipts,cpanResolverToolPins,callers]);assert.deepEqual(e.runs.map(v=>v.row.mode),perlProofModes);for(const [j,run]of e.runs.entries())
		{
			const {row,resolution,traces,files}=run,mode=perlProofModes[j];assert.deepEqual([row.interpreter.configuration,row.interpreter.executableSha256,row.observer,row.resolution],[abi,stockPerlCheckedInterpreters[i],stockPerlPairObserver,hash(resolution)]);assert.deepEqual(Object.keys(traces).sort(),[...pairRoles].sort());checkCpanPairResolution(resolution,packages,cpanResolverToolPins);const sourceBytes=Object.fromEntries(Object.keys(clients).map(name=>[name,readFileSync(new URL("../../tests/fixtures/"+(name==="installed.pl"||name==="failures.pl"?"perl-host-record/":"candidate-perl-pair/")+name,import.meta.url))]));checkPairInstall(row,traces,files,{configuration: abi,mode,executable: stockPerlCheckedInterpreters[i],packages: packs,clients: sourceBytes});assert.deepEqual(row.coldProviders,row.relocatedProviders);assert.equal(row.coldProviders.length,4);for(const provider of row.coldProviders)
			{const command=provider.executable.path;assert.ok(command.endsWith("/"+abi+"/bin/perl"));checkPerlPairProviders(provider,{files,command,interpreter: row.interpreter});}checkStockPerlPairInventory(files,traces,packs);
		}
	}return r;
}
