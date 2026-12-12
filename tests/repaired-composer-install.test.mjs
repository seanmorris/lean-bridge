/** @file Composer replay permits relocated paths, not changed results, archives, or a different release. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {normalizeComposerObservation} from "../scripts/lib/repaired-composer-install.mjs";
import {compareComposerDeliveries} from "../scripts/lib/repaired-composer-deliveries.mjs";
import {repairedComposerInventory} from "../scripts/lib/repaired-composer-inventory.mjs";
import {nativePhpCorpusLane} from "../scripts/lib/successor-native-php-corpus.mjs";
const earlier=readFileSync(new URL("../docs/evidence/successor-c601940/native-php-corpus-hosted.json",import.meta.url));
test("a complete prior Composer bundle, a partial bundle, or a renamed job cannot qualify the repair",()=>{
	const {suites}=JSON.parse(earlier);assert.throws(()=>repairedComposerInventory(earlier,suites));
	assert.throws(()=>repairedComposerInventory(earlier,{aliases: suites.aliases}));
	for(const r of Object.values(suites))Object.assign(r,{run: 48976964458,job: 150640560559});
	assert.throws(()=>repairedComposerInventory(earlier,suites));
});
test("only the authenticated installation root may vary across Composer replays",()=>{
	const pkg="lean-bridge-callables/api",base="/tmp/example/php-native/relocated/vendor/"+pkg+"/",lib="native/linux-x64/libcallables.so";
	assert.deepEqual(normalizeComposerObservation({checks: 3,libraries: {[base+lib]: "payload"}},pkg),{checks: 3,libraries: {[lib]: "payload"}});
	assert.deepEqual(normalizeComposerObservation({api: base+"src/Api.php",calls: 42},pkg),{api: "src/Api.php",calls: 42});
	for(const wrong of ["/tmp/foreign.so",base+base+lib])assert.throws(()=>normalizeComposerObservation({libraries: {[wrong]: "payload"}},pkg));
	assert.throws(()=>normalizeComposerObservation({api: base+"other.php"},pkg));
});
test("a green historical PHP job or another package is not a repaired consumer",()=>{
	const suite="php-aliases",old=JSON.parse(earlier).suites.aliases,previous=nativePhpCorpusLane(suite,old.run,old.job);
	assert.throws(()=>nativePhpCorpusLane(suite,old.run,old.job,true));
	assert.throws(()=>nativePhpCorpusLane(suite,48976964458,old.job,true));
	const repaired=nativePhpCorpusLane(suite,48976964458,150640560559,true);
	assert.notEqual(repaired.verifier,previous.verifier);assert.notEqual(repaired.artifactProduct,previous.artifactProduct);assert.notEqual(repaired.tag,previous.tag);
	assert.throws(()=>compareComposerDeliveries(earlier,"aliases",old));
	assert.throws(()=>compareComposerDeliveries(earlier,"variants",{...old,candidate: repaired.artifactProduct}));
	assert.throws(()=>compareComposerDeliveries(earlier,"aliases",{...old,candidate: repaired.artifactProduct}));
});
