/** @file Reinstall archived PHP-Wasm fields by name, then check the relocated Node and Chromium programs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {build} from "vite";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {browserPhpWasmCorpus} from "../tests/helpers/type-corpus-php-wasm-browser.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkPhpWasmBuild} from "./lib/candidate-php-wasm-build.mjs";
import {corpusPhpEngine,runCorpusPhpInstall} from "./lib/successor-php-wasm-install.mjs";
import {repairedPhpWasmInventory} from "./lib/repaired-php-wasm-deliveries.mjs";
import {installedPhpNullBatch} from "./lib/repaired-php-null-inventory.mjs";

const nullable=process.argv[2]==="--host-null";
const [mode,tar,output,...extra]=process.argv.slice(nullable?3:2);
assert.ok(["historical","repaired"].includes(mode)&&tar&&output&&!extra.length,"Expected [--host-null] historical|repaired ENGINE_TGZ NEW_REPORT");
const read=file=>readFile(new URL("../docs/evidence/"+file,import.meta.url));
const repairedFile=name=>read("package-repair-f3376a0/"+name);
const reports={};
const engine=await corpusPhpEngine(tar);
const blob=file=>readFileSync(new URL("../"+file,import.meta.url));
const helper=name=>import("../tests/helpers/"+name+".mjs");

/**
 * Check the original browser program after npm installation and relocation.
 *
 * @param slug - Corpus suite.
 * @param row - Exact build report, authenticated before extracting its observations.
 * @param deployment - Moved npm project used by the Node application.
 * @param app - Installed package name.
 */
async function checkBrowser(slug,row,deployment,app)
{
	const e=row.phpWasm??row,entry=join(deployment,"entry.mjs");
	await writeFile(entry,"export { default as api } from "+JSON.stringify(app)+";\n",{flag: "wx"});
	await build({
		root: deployment,configFile: false,publicDir: false
		, logLevel: "silent",base: "./"
		, build: {outDir: "bundled",assetsInlineLimit: 0,modulePreload: false
			, rollupOptions: {input: entry,preserveEntrySignatures: "strict",output: {entryFileNames: "consumer.mjs"}}}
	});
	const files={
		"browser.mjs": blob("tests/fixtures/type-corpus/consumers/php-wasm-browser.mjs")
		, "index.html": '<!doctype html><html><head><link rel="icon" href="data:,"></head><body><script type="module" src="./browser.mjs"></script></body></html>'
	};
	for(const [file,bytes] of Object.entries(files))await writeFile(join(deployment,file),bytes,{flag: "wx"});
	for(const file of [...Object.keys(files),"bundled/consumer.mjs"])
		assert.equal(sha256(await readFile(join(deployment,file))),e.deployment[file].sha256,file);
	const {executions,executableSha256,version}=await browserPhpWasmCorpus({
		deployment,environment: process.env
		, library: {id: slug},t: {diagnostic: ()=>{}}
	});
	assert.deepEqual([executableSha256,version],[e.browserSha256,e.browserVersion]);
	assert.deepEqual(executions,e.executions.filter(x=>x.realm==="chromium"));
	return {executableSha256,version,executions};
}

/**
 * Check both passes against the authenticated route-level evidence before keeping one transcript.
 *
 * @param slug - Field suite or HostNull fixture.
 * @param hosted - Original producer reports by build pass.
 * @param install - Original upload, interpreter and relocated Node observations.
 */
async function replay(slug,hosted,install)
{
	const {upload: id,bytes: size,digest}=install.hosted;
	assert.equal(nullable?engine.sha256:engine.integrity,install.engine);
	await withBoundedCandidateArchive({id,size_in_bytes: size,digest},null,128,async root=>{
		for(const pass of ["first","second"])
		{
			const dir=join(root,pass),report=await readFile(join(dir,"report.json"));
			assert.equal(sha256(report),hosted.originals[pass].report);
			if(!nullable)assert.deepEqual(await checkPhpWasmBuild(dir,"php-wasm-"+slug),hosted.rows);
			const rows=[];
			for(const row of JSON.parse(report).reports)
			{
				const route=row.path,source=join(dir,route);
				const handoff=nullable?join(root,"packages",route):join(source,"handoff");
				let browser;
				const node=await runCorpusPhpInstall(slug,source,row,engine,blob,helper,handoff,async(root,app)=>{
					browser=await checkBrowser(slug,row,root,app);
				});
				assert.deepEqual(node,install.routes[route]);
				rows.push({route,browser,node: sha256(canonicalJson(node))});
				console.log(slug,pass,route,"Node and Chromium passed");
			}
			assert.deepEqual(rows.map(r=>r.route),["ordinary-source","reviewed-ir"]);
			if(pass==="first")reports[slug]=rows;
			else assert.deepEqual(rows,reports[slug]);
		}
	});
}
let raw;
if(nullable)
{
	await installedPhpNullBatch(repairedFile,new Set());
	raw=await repairedFile(mode==="historical"?"php-wasm-null-control.json":"php-wasm-null.json");
	const input=JSON.parse(raw),originals=Object.fromEntries(input.records.map(r=>[r.pass,r]));
	const routes=Object.fromEntries(input.installs.map(r=>[r.route,r.run]));
	await replay("host-null",{originals},{engine: input.engine,hosted: input.hosted,routes});
}
else
{
	const historical=await read("successor-c601940/php-wasm-corpus-hosted.json"),repaired=await repairedFile("php-wasm-corpus-hosted.json");
	assert.equal(sha256(repaired),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
	repairedPhpWasmInventory(historical,JSON.parse(repaired));
	raw=mode==="historical"?historical:repaired;
	const {suites}=JSON.parse(raw);
	for(const slug of ["aliases","collections","compounds","variants"])
		await replay(slug,suites[slug].hosted,suites[slug].install);
}
await writeFile(output,canonicalJson({mode,parent: sha256(raw),reports}),{flag: "wx"});
