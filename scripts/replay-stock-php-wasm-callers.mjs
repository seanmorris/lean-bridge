/** @file Replay installed PHP callback applications using the exact archived programs and Chromium. */
import assert from "node:assert/strict";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
import {build} from "vite";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {startSiteServer} from "../site/serve.mjs";
import {runCopiedPhpWasmPage} from "../tests/helpers/copied-fixture-php-wasm.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkPhpWasmBuild} from "./lib/candidate-php-wasm-build.mjs";
import {installVerifiedNpmByName} from "./lib/candidate-zend-npm-install.mjs";
import {repairedPhpWasmInventory} from "./lib/repaired-php-wasm-deliveries.mjs";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {corpusPhpEngine,corpusPhpPackages} from "./lib/successor-php-wasm-install.mjs";

const [mode,tar,output,...rest]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&tar&&output&&!rest.length,"Expected historical|repaired INTERPRETER_TGZ NEW_REPORT");
const bytes=folder=>readFile(new URL("../docs/evidence/"+folder+"/php-wasm-corpus-hosted.json",import.meta.url));
const historical=await bytes("successor-c601940"),repaired=await bytes("package-repair-f3376a0");
assert.equal(sha256(repaired),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
repairedPhpWasmInventory(historical,JSON.parse(repaired));
const parent=mode==="repaired"?repaired:historical,{suites}=JSON.parse(parent);
const engine=await corpusPhpEngine(tar);
const executablePath=process.env.CHROMIUM_PATH??chromium.executablePath();
const browserHash=sha256(await readFile(executablePath));

/**
 * Restage only the original consumer files with an offline npm installation.
 *
 * @param slug - Callable suite.
 * @param dir - Verified handoff and its captured caller files.
 * @param row - Original build observation.
 * @param scratch - Empty application workspace.
 */
async function replay(slug,dir,row,scratch)
{
	const route=row.path,{install,hosted}=suites[slug],expected=hosted.routes[route];
	assert.equal(expected.tools.browser,browserHash);
	assert.equal(engine.integrity,install.engine);
	const entries=[];
	for(const role of ["component","runtime"])
	{
		const pkg=row.packages.find(p=>p.role===role&&p.ecosystem==="npm");
		const [archive]=pkg.artifacts;
		assert.match(archive.path,/^packages\/php-wasm\/archives\/[\w@.+-]+\.tgz$/u);
		entries.push({name: pkg.name,version: pkg.version,sha256: archive.sha256,bytes: await readFile(join(dir,"handoff",archive.path))});
	}
	const packages=corpusPhpPackages(slug,entries),fresh=join(scratch,"fresh"),root=join(scratch,"moved");
	await mkdir(fresh);
	const graph=await installVerifiedNpmByName(fresh,[...packages,engine],{[packages[0].name]: "1.0.0"});
	assert.deepEqual(graph,install.routes[route].graph);
	await rename(fresh,root);
	for(const name of ["strict.php","weak.php","driver.mjs","node.mjs","browser.mjs","entry.mjs","index.html"])
	{
		await copyFile(join(dir,"caller",name),join(root,name));
		assert.equal(sha256(await readFile(join(root,name))),expected.programs[name]??expected.sources[name.replace(/\.php$/u,"")],name);
	}
	await build({
		root,configFile: false,publicDir: false,logLevel: "silent",base: "./"
		, build: {outDir: "bundled",assetsInlineLimit: 0,modulePreload: false
			, rollupOptions: {input: join(root,"entry.mjs"),preserveEntrySignatures: "strict",output: {entryFileNames: "consumer.mjs"}}}});
	const observations=[];
	for(const loading of ["startup","lazy"])for(const typing of ["weak","strict"])
	{
		const stdout=runCleanStockApplication(process.execPath,["node.mjs","embedded",loading,typing,packages[0].name]
			,{cwd: root,env: {PATH: "/no-build-tools",HOME: scratch},timeout: 120000,maxBuffer: 4<<20});
		observations.push({realm: "node",arrangement: "embedded",...JSON.parse(stdout)});
	}
	const server=await startSiteServer({root,base: "/copied/"});
	try
	{
		assert.equal(browser.version(),expected.browserVersion);
		for(const loading of ["startup","lazy"])for(const typing of ["weak","strict"])
		{
			const result=await runCopiedPhpWasmPage(browser,server.url,loading,typing);
			observations.push({realm: "chromium",arrangement: "bundled",...result});
		}
	}
	finally
	{await server.close();}
	assert.deepEqual(observations,row.executions.filter(e=>e.arrangement!=="composer"));
	return {route,observations};
}

const reports={},browser=await chromium.launch({executablePath,headless: true});
try
{
	for(const slug of ["callables","structured-callables"])
	{
		const {install,hosted}=suites[slug],{upload: id,bytes: size,digest}=install.hosted;
		await withBoundedCandidateArchive({id,size_in_bytes: size,digest},null,128,async root=>{
			for(const pass of ["first","second"])
			{
				const dir=join(root,pass),raw=await readFile(join(dir,"report.json"));
				assert.equal(sha256(raw),hosted.originals[pass].report);
				assert.deepEqual(await checkPhpWasmBuild(dir,"php-wasm-"+slug),hosted.rows);
				const rows=[];
				for(const row of JSON.parse(raw).reports)
				{
					const scratch=await mkdtemp(join(tmpdir(),"php-stock-client-"));
					try
					{rows.push(await replay(slug,join(dir,row.path),row,scratch));}
					finally
					{await rm(scratch,{recursive: true,force: true});}
					console.log(slug,pass,row.path,"Node and Chromium passed");
				}
				if(pass==="first")reports[slug]=rows;
				else assert.deepEqual(rows,reports[slug]);
			}
		});
	}
}
finally
{await browser.close();}
await writeFile(output,canonicalJson({mode,parent: sha256(parent),browserHash,reports}),{flag: "wx"});
