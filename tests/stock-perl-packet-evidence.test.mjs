import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {earlierPerlPackets} from "../scripts/lib/repaired-perl-packet-builds.mjs";
import {checkStockPacketApplication} from "../scripts/lib/stock-perl-packet-evidence.mjs";
test("stock packet clients must resolve both archives by component name and reuse the installed caller after the move",async()=>{
	const read=p=>readFile(new URL("../"+p,import.meta.url)),old=await earlierPerlPackets(),ref=old.records.compounds["ordinary-source"];
	const raw=await read("docs/evidence/package-repair-f3376a0/perl-packet-control-compounds-ordinary.json");
	assert.equal(sha256(raw),"654d43258ca4d199e3dde0c687f6777f88cfc67d350d2b6d8d6bab354564d5e5");
	const control=JSON.parse(raw),inputs={client:{perl:await read("tests/fixtures/compound-consumers/perl.pl")},bounds:{perl:await read("tests/fixtures/candidate-perl-packet-fields/compounds.pl")}};
	const check=x=>checkStockPacketApplication(x,ref,inputs);assert.equal(check(control).semantic,ref.group.trials[0].semantic);
	assert.deepEqual([control.group,control.originals],[ref.group,ref.originals]);
	for(const edit of [r=>r.stock.pop(),r=>r.entries.reverse(),r=>r.stock[1].resolutions[0].requested.push("LeanBridge::Runtime"),
		r=>r.client.installs[1].relocated.output="ok",r=>r.client.installs[3].traces.component.operation="prebuilt-xs",
		r=>r.client.installs[3].interpreter.executableSha256=r.interpreters["5.38.2-threaded"]]){
		const bad=structuredClone(control);edit(bad);assert.throws(()=>check(bad));
	}
});
