/** @file Authenticate the original PHP-Wasm uploads; qualify only positions exercised from the installed public API. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { sha256 } from "../src/capsule/node.mjs";
import { installedSuiteLanes } from "./lib/candidate-installed-origin.mjs";
import { replayInstalledSuite } from "./lib/candidate-suite-replay.mjs";
import { checkPhpWasmBuild } from "./lib/candidate-php-wasm-build.mjs";
import { replayWasmPackages } from "./lib/candidate-php-wasm-installed.mjs";
import { phpPositionFacts } from "./lib/candidate-php-positions.mjs";
import {successorPhpWasmOrigin} from "./lib/successor-php-wasm-origin.mjs";
import {originalPhpEmbeddedResults} from "./lib/successor-php-embedded-results.mjs";

const args=process.argv.slice(2),unified=args[0]==="--successor",ids=unified?args.splice(0,3):null;
assert.ok(["php-wasm-callables","php-wasm-compounds","php-wasm-structured-callables"].includes(args[1]));
const lane=unified?successorPhpWasmOrigin(args[1],Number(ids[1]),Number(ids[2])):installedSuiteLanes.phpWasm;
await replayInstalledSuite(lane,args,checkPhpWasmBuild,async({cwd,git,suite,first,second,events})=>{
	const read=async(p)=>readFile(p,"utf8"),helper=name=>import(pathToFileURL(join(cwd,"tests/helpers",name+".mjs")));
	const structured=suite==="php-wasm-structured-callables",compound=suite==="php-wasm-compounds",routes={}; let positions;
	for(const folder of [first,second])
	{
		for(const row of JSON.parse(await read(join(folder,"report.json"))).reports)
		{
			const {path}=row,dir=join(folder,path),ir=JSON.parse(await read(join(dir,"model.json"))).bindingIr;
			const facts=await replayWasmPackages(dir,suite,row),sources={},programs={};
			let tools,source;
			if(compound)
			{
				const {phpWasmCompoundConsumer: caller,phpWasmCompoundRequest: request}=await helper("php-wasm-compound-fixture");
				const e=row.phpWasm; source=caller("weak",path);
				for(const mode of ["weak","strict"])
				{
					sources[mode]=sha256(caller(mode,path));assert.equal(e.consumerSources[mode],sources[mode]);assert.equal(e.deployment[mode+".php"].sha256,sources[mode]);
				}
				for(const a of ["composer","embedded"]) assert.equal(e.requests[a],sha256(request(a)));
				for(const [f,dst] of [["php-wasm","driver"],["php-wasm-node","node"],["php-wasm-browser","browser"]])
				{
					const h=sha256(git("show","HEAD:tests/fixtures/type-corpus/consumers/"+f+".mjs")); programs[dst+".mjs"]=h;assert.equal(e.deployment[dst+".mjs"].sha256,h);
				}
				assert.equal(e.driverSha256,programs["driver.mjs"]);assert.equal(e.host.version,"0.1.0");
				const host={};for(const f of ["package.json","PhpNode.mjs","PhpWeb.mjs"])
				{
					host[f]=e.host.files[f].sha256;assert.equal(e.deployment["node_modules/php-wasm/"+f].sha256,host[f]);
				}
				tools={node: e.nodeSha256,browser: e.browserSha256,host};
			}
			else
			{
				source=structured ? await (await helper("php-wasm-structured-callable-fixture")).phpWasmStructuredCallableConsumer(path) : git("show","HEAD:tests/fixtures/callable-consumers/php-wasm.php").toString().replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir" ? "value" : "arg")+"';");
				source=source.replace("require 'vendor/autoload.php';","");assert.equal(row.consumerSha256,sha256(source));
				const caller=join(dir,"caller");
				for(const mode of ["weak","strict"])
				{
					const s=source.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict" ? 1 : 0)+");");
					assert.equal(await read(join(caller,mode+".php")),s);sources[mode]=sha256(s);
				}
				for(const f of ["driver.mjs","node.mjs","browser.mjs","entry.mjs","index.html"]) programs[f]=sha256(await readFile(join(caller,f)));
				assert.equal(programs["driver.mjs"],row.driverSha256);
				tools=JSON.parse(await read(join(caller,"tools.json")));
				assert.deepEqual(Object.keys(tools.host).sort(),["PhpNode.mjs","PhpWeb.mjs","package.json"]);
			}
			for(const h of Object.values(tools.host)) assert.match(h,/^[a-f0-9]{64}$/u);
			for(const [hash,tail] of [[tools.node,"/node"],[tools.browser,"/chrome"]])
				assert.equal(events.filter(e=>e.startsWith(hash+"  /") && e.endsWith(tail)).length,1,"Hosted tool mismatch: "+tail);
			assert.ok(events.some(e=>e.includes(facts.browserVersion)));assert.ok(events.includes(row.packages[0].runtimeIdentity+"  build/candidate-runtime/php-wasm-runtime/runtime.json"));
			const claim=phpPositionFacts(suite,ir,source);
			if(positions) assert.deepEqual(positions,claim); else positions=claim;
			const evidence={...facts,sources,programs,tools};
			if(folder===second) assert.deepEqual(evidence,routes[path]); else routes[path]=evidence;
		}
	}
	return {positions,routes,...unified?{embedded: await originalPhpEmbeddedResults(suite,first,second)}:{}};
});
