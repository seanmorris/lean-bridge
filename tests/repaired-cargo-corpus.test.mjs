/** @file Check exact compiler refusals and stock Cargo clients independently of release qualification. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {cargoCorpusInputs,cargoNegativeSources} from "../scripts/lib/repaired-cargo-corpus.mjs";

const path="docs/evidence/successor-c601940/cargo-corpus-hosted.json",raw=readFileSync(new URL("../"+path,import.meta.url));
assert.equal(sha256(raw),"41a824ab63f9a6b2f1665efabb54b7d438d29a458577b21332a9449c48ecdd6e");const old=JSON.parse(raw);
const file=path=>execFileSync("git",["show",old.product+":"+path],{cwd: new URL("../",import.meta.url),encoding: "utf8"});
for(const [suite,stem] of [["callables","callable"],["compounds","compound"],["structured-callables","structured-callable"]])
	test(suite+" replays the original Rust caller and all its rejected programs, not just diagnostic codes",()=>{
		const rows=old.results[suite],{source,example}=cargoCorpusInputs(suite,file),helper=file("tests/helpers/rust-"+stem+"-install.mjs");
		for(const row of rows)
		{
			assert.equal(sha256(source),row.facts.caller);
			if(suite==="structured-callables")assert.equal(sha256(example),row.facts.documentedSourceSha256);
			const neg=cargoNegativeSources(suite,helper,row.facts.rejected);
			assert.equal(neg.length,suite==="callables"?8:11);
			const bad=structuredClone(row.facts.rejected);bad[0].sourceSha256=bad[1].sourceSha256;
			assert.throws(()=>cargoNegativeSources(suite,helper,bad));
			assert.throws(()=>cargoNegativeSources(suite,helper,row.facts.rejected.slice(1)));
			assert.throws(()=>cargoNegativeSources(suite,helper.replace("const negatives = [","const negatives = [\ninvalid"),row.facts.rejected));
		}
	});
