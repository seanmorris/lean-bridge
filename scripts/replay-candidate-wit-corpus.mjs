/** @file Authenticate the original WIT archives and attribute only values observed by the deployed public caller. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { sha256 } from "../src/capsule/node.mjs";
import { checkWitBuild } from "./lib/candidate-wit-corpus.mjs";
import { witPositionFacts } from "./lib/candidate-wit-positions.mjs";
import { installedSuiteLanes } from "./lib/candidate-installed-origin.mjs";
import { replayInstalledSuite } from "./lib/candidate-suite-replay.mjs";

await replayInstalledSuite(installedSuiteLanes.wit,process.argv.slice(2),checkWitBuild,async({cwd,suite,first,rows,events})=>{
	const from=f=>import(pathToFileURL(join(cwd,f))),sources={}; let positions;
	for(const row of rows)
	{
		const dir=join(first,row.path),ir=JSON.parse(await readFile(join(dir,"model.json"))).bindingIr;
		const helper=name=>from("tests/helpers/"+name+".mjs");
		let caller;
		if(suite==="wit-callables") caller=await (await helper("wit-callable-consumer")).witCallableConsumer();
		else if(suite==="wit-compounds") caller=await (await helper("wit-compound-fixture")).witCompoundConsumer();
		else
		{
			const {compileCopiedWitModel}=await from("src/backends/wit/copied-model.mjs");
			caller=await (await helper("wit-structured-callable-fixture")).witStructuredConsumer(compileCopiedWitModel(ir,{},{callables: true}));
		}
		sources[row.path]=sha256(caller);assert.equal(sources[row.path],row.facts.caller);
		const facts=witPositionFacts(suite,ir,caller);
		if(positions) assert.deepEqual(facts,positions); else positions=facts;
		assert.equal(events.filter(s=>s===row.facts.compiler+"  /usr/bin/cc").length,1);
		if(suite==="wit-compounds")
			assert.equal(events.filter(s=>s.startsWith(row.facts.wasmTools+"  /") && s.endsWith("/.toolchains/wasm-tools/bin/wasm-tools")).length,1);
	}
	return {positions,sources};
});
