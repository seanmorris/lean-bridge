/** @file Only the ordinary and reviewed Rust iterator signatures are established by these four crate pairs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {rustLockPackages} from "../../tests/helpers/rust-task-install.mjs";
import {dialsCratePair} from "./candidate-rust-immediate-install.mjs";
import {checkRustDialsInstall,rustDialsProducer} from "./candidate-rust-dials-archive.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
import {dialsInstalledKeys} from "./candidate-dials-installed-keys.mjs";
const load=p=>readFileSync(new URL("../../"+p,import.meta.url));
const trees=["be6b801961072ed9be7a62e884f04c2f684173de6fd529ca4f68397e8011ad9e","0b9d8dceb6ee6aebc96a68ba38391bdcabeff2d108ed80caf5352b316af8f0f7"];
const original=[16313903863,16313297602],builds=["29daa44a889eb25c4e2e1c3dfada3fa2a8eef8bc732d786585c71c162efbb091","fa16f1b611ce6f21cdaaa8cab812103533764c641001dac361e8a779819e9302"];
/**
 * Validate the installed evidence for Rust synchronous iterators.
 *
 * @param r - Recorded package and application evidence for Rust synchronous iterators.
 */
export function rustImmediateKeys(r)
{
	const inputs={client: load("tests/fixtures/native-immediate-cursor/consumer.rs"),boundary: load("tests/fixtures/candidate-rust-immediate/observations.rs")};
	const deps=rustLockPackages(load("src/backends/rust/sync-component.lock").toString()).filter(p=>p.source);
	return dialsInstalledKeys(r,{
		producer: rustDialsProducer
		, scope: "installed-rust-synchronous-iterator"
		, profile: "rust"
		, trees
		, original
		, builds
		, sources: "cda1a24cf4444e5aa8bbff2015b16a2d9d2cb1aa6ee7d956dc46dfe4ff897176"
		, /**
		 * Match the original and freshly installed Cargo artifacts to this build.
		 *
		 * @param s - Producer package and installation record.
		 * @param fresh - Independent installation of the same archives.
		 */
		inspect(s,fresh){
			const pkgs=dialsCratePair(Object.values(s.packages)),{component,provider}=pkgs;assert.deepEqual(pkgs,s.packages);
			const hashes={...s.install.inner};for(const v of [hashes.component,hashes.runtime])assert.match(v,/^[a-f0-9]{64}$/u);
			const crates={pair: pkgs,hashes,publicApi: s.install.publicApi,dependencies: [...deps,{name: provider.name,version: provider.version,source: "registry+https://github.com/rust-lang/crates.io-index",checksum: provider.artifacts[0].sha256}]};
			checkRustDialsInstall(s.install,crates,inputs);checkRustDialsInstall(fresh,crates,inputs);return {component: component.artifacts[0].sha256,runtime: provider.artifacts[0].sha256};
		}
	});
}
/**
 * Register verified positions for Rust synchronous iterators.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addRustImmediateCells(exact,ledger,read)
{
	if(!ledger.rustImmediate)return 0;
	assert.deepEqual(ledger.rustImmediate.verification,{run: 48364272743,job: 148518879602,artifact: 16314234069});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {immediate: ["rustImmediate","23449338db12dd36055efd220a001ae454adf118e2175412f00c24a065f491a3"]},prefix: "rust-",keys: rustImmediateKeys});
}
