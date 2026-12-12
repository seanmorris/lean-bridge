/** @file A field restore must use its published component, route and original transitive classpath. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {jvmFieldControlSet} from "../scripts/lib/repaired-jvm-field-controls.mjs";
import {loggedSharedArchives} from "../scripts/lib/repaired-jvm-resolution.mjs";
import {mavenFeedSha} from "../scripts/lib/candidate-jvm-maven-prerequisites.mjs";

test("all six field packages restore by coordinate from their original uploads",async()=>{
	const read=f=>readFile(new URL("../docs/evidence/"+f,import.meta.url));
	const historical=await read("successor-c601940/jvm-fields-hosted.json"),raw=await read("package-repair-f3376a0/jvm-field-install-controls.json");
	assert.equal(sha256(raw),"3498c18daa34cc405a68f8fc7f3bebbd1a6f7422c3af9f05b9a79d3975ac237e");
	const {suites}=JSON.parse(raw);assert.equal(canonicalJson(jvmFieldControlSet(historical,suites)),raw.toString());
	for(const change of [
		s=>{delete s.collections;}
		, s=>{s.variants.upload=s.aliases.upload;}
		, s=>{s.aliases.restores["ordinary-source"]=s.aliases.restores["reviewed-ir"];}
		, s=>{s.collections.restores["ordinary-source"].direct.push("org.jetbrains.kotlin:kotlin-stdlib:2.2.0");}
		, s=>{s.variants.restores["reviewed-ir"].paths.pop();}
	]){
		const bad=structuredClone(suites);change(bad);assert.throws(()=>jvmFieldControlSet(historical,bad));
	}
});
test("field builds cannot consume the callable corpus' second-build manifest markers",()=>{
	const feed="Verified third-party Maven feed: "+mavenFeedSha+" (460 files, no project packages)";
	const lines=[feed,...["collections","aliases","variants"].map(s=>s+" second shared original archives "+sha256(s))];
	assert.deepEqual(Object.keys(loggedSharedArchives(lines,true)),["collections","aliases","variants"]);
	assert.throws(()=>loggedSharedArchives(lines));assert.throws(()=>loggedSharedArchives(lines.slice(0,-1),true));
	assert.throws(()=>loggedSharedArchives([...lines,lines[1]],true));
});
