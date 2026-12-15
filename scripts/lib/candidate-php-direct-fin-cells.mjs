/** @file Native PHP Fin credits require the actual Composer payload, dependency, and both PHP strictness modes. */
import assert from "node:assert/strict";
import {addDirectFinHostCells} from "./candidate-direct-fin-host-cells.mjs";
import {phpFinBoundary,phpFinSources,phpFinTrees} from "./candidate-php-direct-fin.mjs";
import {comparePhpFinLibraries,phpDirectFinTrial,phpDirectVerifier} from "./candidate-php-direct-fin-replay.mjs";

const hex=h=>assert.match(h,/^[0-9a-f]{64}$/u);
/**
 * Match the shipped packages and tools to the release used to test direct native PHP Fin arguments and results.
 *
 * @param release - Recorded release with its archive inventory.
 * @param packages - Component and runtime package details from the replay.
 * @param tools - Toolchain identities captured during installation.
 */
function check(release,packages,tools)
{
	assert.match(tools.version,/^8\.3\./u);assert.match(tools.composerVersion,/^Composer version 2\./u);
	assert.deepEqual(Object.keys(packages).sort(),["c","php"]);const {php: p,c}=packages;
	assert.deepEqual([tools.php,tools.composer,p.runtime],[p.php,p.composer,c.runtime]);comparePhpFinLibraries(c.libraries,p.libraries);
	assert.equal(p.api,"079a3a8ce6adcb3a5b4a9b4a06cfda8655985f736ff6dcdea504c4a6b0a2fba0");
	const archives=release.archives;assert.deepEqual(Object.keys(archives).sort(),["c","php-native"]);
	for(const [target,path] of [["c","archives/native-fin-1.0.0-c.tar.gz"],["php-native","archives/lean-bridge-fixtures-native-fin-1.0.0-linux-x86_64.zip"]])
	{assert.equal(archives[target].length,1);const [a]=archives[target];assert.equal(a.path,path);hex(a.sha256);assert.ok(Number.isSafeInteger(a.bytes)&&a.bytes>0);}
	assert.equal(archives["php-native"][0].sha256,p.archive);
	for(const h of [p.dependencyZip.sha256,p.php,p.composer,p.api,p.source,p.manifest,p.fileSet,p.runtime,p.dependency,p.feed,c.header,c.manifest,c.fileSet,...p.strict])hex(h);
	assert.ok(p.dependencyZip.bytes>0);assert.equal(p.strict.length,2);assert.notEqual(...p.strict);
	return p.archive;
}
/**
 * Register verified positions for direct native PHP Fin arguments and results.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export const addPhpDirectFinCells=(exact,ledger,read)=>addDirectFinHostCells(exact,ledger,read,{pin: "phpDirectFin",name: "php-direct-fin",profile: "php-native",maxMiB: 256,verifier: phpDirectVerifier,sources: phpFinSources,trees: phpFinTrees,bounds: {"php-native": phpFinBoundary},check,trial: phpDirectFinTrial});
