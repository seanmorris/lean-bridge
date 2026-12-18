/** @file Composer's validated prebuilt component exercises a native PHP caller, not PHP-Wasm. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {phpDialsProducer,checkPhpDialsInstall} from "./candidate-php-dials-archive.mjs";
import {phpDialsPackage} from "./candidate-php-immediate-install.mjs";
import {dialsInstalledKeys} from "./candidate-dials-installed-keys.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
const load=p=>readFileSync(new URL("../../tests/fixtures/"+p,import.meta.url));
/**
 * Validate the installed evidence for native PHP synchronous iterators.
 *
 * @param r - Recorded package and application evidence for native PHP synchronous iterators.
 */
export function phpImmediateKeys(r)
{
	const inputs={client: load("native-immediate-cursor/consumer.php"),boundary: load("candidate-php-immediate/observations.php")};
	return dialsInstalledKeys(r,{
		producer: phpDialsProducer
		, scope: "installed-native-php-synchronous-iterator"
		, profile: "php-native"
		, trees: ["c331316a8c5711ba79fa8f858e58a203bc3f458adb57bd40a01ee788e1b85ed4","a31a4c3bc9a9d694f600e7199b6b65e2c3e5b5fcd3474213b5d3eff714e549d5"]
		, original: [16313362784,16312399103]
		, builds: ["4ed3c9eb057bf6bf004eddb51e19bc3db5c243d55689af3740060b6ec2605df1","e0c7dd99de889dfe0039deba107c6c9bbfb651e5229b51cbb5ef17def6b4fa9b"]
		, sources: "4737fe96d73b08ba5d8d8aa6362d2d529c9da7951948860bc66454fbeb241539"
		, /**
		 * Match the original and freshly installed Composer artifacts to this build.
		 *
		 * @param s - Producer package and installation record.
		 * @param fresh - Independent installation of the same archives.
		 * @param i - Author route index in the pinned build list.
		 */
		inspect(s,fresh,i){
			const {package: p}=phpDialsPackage([s.package]),install=s.install;
			const archive={package: p,inner: install.inner,publicApi: "1d2484c095a4ec42ce0e958030d63777b8b86683af82ec6e20aa8635185d76f9",dist: ["ddcfb4bb7327e4901d182a89b0258ded2fed35c3","8cfce2266db64fe8cf63987d1b090472d2f57e67"][i]};
			assert.equal(install.resolved[0].shasum,"e20e8331979e666b341940339c75f2fb0e9244ea");checkPhpDialsInstall(install,archive,inputs);checkPhpDialsInstall(fresh,archive,inputs);
			return {component: p.artifacts[0].sha256,runtime: p.runtimeIdentity};
		}
	});
}
/**
 * Register verified positions for native PHP synchronous iterators.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPhpImmediateCells(exact,ledger,read)
{
	if(!ledger.phpImmediate)return 0;
	assert.deepEqual(ledger.phpImmediate.verification,{run: 48365674587,job: 148523851324,artifact: 16312604262});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {immediate: ["phpImmediate","d74d3590c3fabe64ebcf4609a271bfb376ffd7d7d79f67d491c1cd7e17d8073d"]},prefix: "php-",keys: phpImmediateKeys});
}
