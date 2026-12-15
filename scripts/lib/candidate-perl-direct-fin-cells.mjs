/** @file All four Perl ABIs and both XS delivery modes qualify four cells, not 32 sets of cells. */
import assert from "node:assert/strict";
import {addDirectFinHostCells} from "./candidate-direct-fin-host-cells.mjs";
import {perlFinBoundary,perlFinSources,perlFinTrees} from "./candidate-perl-direct-fin.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";
import {perlDirectFinTrial,perlDirectVerifier} from "./candidate-perl-direct-fin-replay.mjs";
const hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
/**
 * Match the shipped packages and tools to the release used to test direct Perl Fin arguments and results.
 *
 * @param release - Recorded release with its archive inventory.
 * @param packages - Component and runtime package details from the replay.
 * @param tools - Toolchain identities captured during installation.
 */
function check(release,packages,tools)
{
	assert.deepEqual(Object.keys(packages).sort(),["component","interpreters","runtime"]);assert.deepEqual(Object.keys(release.archives).sort(),["component","runtime"]);
	assert.deepEqual(packages.interpreters,tools.executables);assert.deepEqual(Object.keys(tools.executables).sort(),perlProofConfigs);Object.values(tools.executables).forEach(hex);
	const {component: c,runtime: r}=packages;assert.deepEqual([c.name,c.version,r.name],["LeanBridge-NativeFin","1.000","LeanBridge-Runtime"]);
	assert.equal(c.runtime,r.runtime);assert.deepEqual(c.requires,[{ecosystem: "cpan",name: r.name,version: r.version}]);assert.deepEqual(r.requires,[]);
	assert.equal(c.api,"c8684bc12a49378f276cc872796c77cab84534ca677244ddc911ba75ce3abb12");hex(c.xs);hex(c.module);
	for(const role of ["component","runtime"])
	{
		const p=packages[role],a=release.archives[role];assert.equal(a.path,"archives/"+p.name+"-"+p.version+".tar.gz");assert.equal(a.sha256,p.archive);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);
		for(const h of [p.archive,p.manifest,p.fileSet,p.runtime])hex(h);assert.deepEqual(p.prebuilt.map(v=>v.abi.api_version+":"+v.abi.useithreads).sort(),["36:","36:define","38:","38:define"]);p.prebuilt.forEach(v=>hex(v.payload));
	}
	return c.archive;
}
/**
 * Register verified positions for direct Perl Fin arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export const addPerlDirectFinCells=(exact,ledger,read)=>addDirectFinHostCells(exact,ledger,read,{pin: "perlDirectFin",name: "perl-direct-fin",profile: "perl",maxMiB: 256,verifier: perlDirectVerifier,sources: perlFinSources,trees: perlFinTrees,bounds: {perl: perlFinBoundary},check,trial: perlDirectFinTrial});
