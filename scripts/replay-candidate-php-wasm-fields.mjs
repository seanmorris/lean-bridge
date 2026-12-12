/** @file Compare both complete PHP-Wasm package builds and twelve public loading arrangements per route. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../src/capsule/node.mjs";
import { phpWasmFieldOrigin } from "./lib/candidate-installed-origin.mjs";
import {successorPhpWasmOrigin} from "./lib/successor-php-wasm-origin.mjs";
import {originalPhpEmbeddedResults} from "./lib/successor-php-embedded-results.mjs";
import { replayInstalledSuite } from "./lib/candidate-suite-replay.mjs";
import { checkPhpWasmBuild } from "./lib/candidate-php-wasm-build.mjs";

const args=process.argv.slice(2),unified=args[0]==="--successor",ids=unified?args.splice(0,3):null;
const lane=unified?successorPhpWasmOrigin("php-wasm-collections",Number(ids[1]),Number(ids[2])):phpWasmFieldOrigin;
const [checkout,out,...saved]=args;
await replayInstalledSuite(lane,[checkout,lane.only,out,...saved],checkPhpWasmBuild,async({git,first,second,rows,events})=>{
	const drivers=Object.fromEntries([["php-wasm","driver"],["php-wasm-node","node"],["php-wasm-browser","browser"]].map(([src,dest])=>[dest+".mjs",sha256(git("show","HEAD:tests/fixtures/type-corpus/consumers/"+src+".mjs"))]));
	const tools={};for(const folder of [first,second])
	{
		const {reports}=JSON.parse(await readFile(join(folder,"report.json")));
		for(const [i,r] of reports.entries())
		{
			const e=r.phpWasm,f=rows[i].installed;assert.equal(e.driverSha256,drivers["driver.mjs"]);assert.equal(e.host.version,"0.1.0");
			for(const [path,h] of Object.entries(drivers)) assert.equal(e.deployment[path].sha256,h);
			const host={};for(const p of ["package.json","PhpNode.mjs","PhpWeb.mjs"])
			{host[p]=e.host.files[p].sha256;assert.equal(e.deployment["node_modules/php-wasm/"+p].sha256,host[p]);}
			if(tools[r.path]) assert.deepEqual(tools[r.path],host);else tools[r.path]=host;
			for(const [digest,tail] of [[f.node,"/node"],[f.browser,"/chrome"]]) assert.equal(events.filter(l=>l.startsWith(digest+"  /") && l.endsWith(tail)).length,1);
			assert.ok(events.some(l=>l.includes(f.browserVersion)));assert.ok(events.includes(rows[i].runtime+"  build/candidate-runtime/php-wasm-runtime/runtime.json"));
		}
	}
	const sourceInputs=Object.fromEntries(lane.verifierInputs.map(p=>[p,sha256(git("show","HEAD:"+p))]));
	return {drivers,tools,sourceInputs,...unified?{embedded: await originalPhpEmbeddedResults(lane.only,first,second)}:{}};
});
