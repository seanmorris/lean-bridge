/** @file Reinstall the original second handoff on a different runner. Neither consumer has the author or Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {stationInputs,stationLanes} from "./lib/candidate-station-fields.mjs";
import {openStationOriginals,stationOrigin,stationSpec} from "./lib/candidate-station-originals.mjs";
import {stationReceiptKeys} from "./lib/candidate-station-receipt.mjs";
import {checkStationInstall} from "./lib/candidate-station-field-archives.mjs";
const [checkout,out,...extra]=process.argv.slice(2);assert.ok(checkout&&out&&!extra.length);
const cwd=await realpath(checkout),preflight=out==="--preflight",git=(...a)=>execFileSync("git",a,{cwd});
assert.equal(cwd,await realpath(process.cwd()));assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);
const get=p=>git("show","HEAD:"+p),load=p=>import(pathToFileURL(join(cwd,p)));
const inputs=Object.fromEntries(Object.keys(stationLanes).map(l=>[l,stationInputs(l,get)]));
for(const [p,h] of Object.entries({...inputs.php.sources,...inputs.ruby.sources}))assert.equal(sha256(await readFile(join(cwd,p))),h);
const {installPhpIOComponents}=await load("tests/helpers/php-io-install.mjs");
if(preflight)
{console.log("Verified both immutable Station callers and offline installer");process.exit(0);}
const missing=p=>assert.rejects(lstat(p),{code: "ENOENT"});
assert.equal(process.env.GITHUB_ACTIONS,"true");await missing(process.env.LEAN_BRIDGE_LEAN_PREFIX);
const origin=fetchCandidateTrialOrigin(stationSpec,stationOrigin)
	, php=await realpath(process.env.LEAN_BRIDGE_PHP)
	, ruby=await realpath(process.env.LEAN_BRIDGE_RUBY)
	, gem=await realpath(process.env.LEAN_BRIDGE_GEM)
	, composer=await realpath(process.env.LEAN_BRIDGE_COMPOSER);
const run=(exe,args,dir,env)=>execFileSync(exe,args,{cwd: dir,env,encoding: "utf8",maxBuffer: 4<<20,timeout: 180000}).trim();
const tools={
	php: sha256(await readFile(php))
	, ruby: sha256(await readFile(ruby))
	, composer: sha256(await readFile(composer))
	, phpVersion: run(php,["-n","-r","echo PHP_VERSION;"],cwd,{})
	, rubyVersion: run(ruby,["-e","print RUBY_DESCRIPTION"],cwd,{})};
const records={};
/**
 * Reinstall the Station field package for one target and author route.
 *
 * @param lane - Target-specific installation and verification settings.
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param dir - Working directory for the selected host.
 * @param original - Original input or control for this comparison.
 */
async function reinstall(lane,root,route,dir,original)
{
	const s=stationLanes[lane],{facts,files}=original,feed=join(dir,"feed"),stage=join(dir,"stage"),local=join(stage,"local")
		, a=join(dir,"cold"),b=join(dir,"moved"),client=lane==="php"?"client.php":"consumer.rb",source=get(inputs[lane].clients[s.host].path);
	await mkdir(stage);await mkdir(local);await cp(join(root,"second",route,"handoff"),feed,{recursive: true,errorOnExist: true,force: false});
	if(lane==="php")
	{
		const {components}=await installPhpIOComponents(stage,local,a,[feed]);assert.equal(components[0].receiptSha256,facts.receipt);
	}else
	{
		const home=join(stage,"home");await mkdir(home);
		run(ruby,[gem,"install","--local","--no-document","--ignore-dependencies","--install-dir",local,join(feed,facts.archive.path)],stage,
			{HOME: home,PATH: dirname(ruby),LANG: "C.UTF-8",GEM_HOME: local,GEM_PATH: local});
		const cached=join(local,"cache",s.file);assert.equal(sha256(await readFile(cached)),facts.archive.sha256);await rm(cached);
		await rename(local,a);
	}
	await rm(stage,{recursive: true});await rm(feed,{recursive: true});await missing(stage);await missing(feed);
	await writeFile(join(a,client),source,{flag: "wx"});
	const invoke=async d=>{
		const env={PATH: "/no-tools",HOME: d,TMPDIR: d,LANG: "C.UTF-8",LEAN_NUM_THREADS: "1"},phpLane=lane==="php";
		const payload=phpLane?join(d,"vendor/lean-bridge/workshop"):join(d,"gems/workshop-1.0.0-x86_64-linux");
		assert.equal(await checkStationInstall(payload,files),facts.files);assert.equal(sha256(await readFile(join(d,client))),sha256(source));
		let observed;
		if(phpLane)
		{
			const ffi=run(php,["-n","-r","echo (int)extension_loaded('ffi');"],d,env);
			assert.ok(ffi==="0"||ffi==="1");observed=run(php,["-n",...ffi==="0"?["-d","extension=ffi"]:[],"-d","ffi.enable=1",client,join(d,"vendor/autoload.php")],d,env);
		}else
		{
			assert.equal(sha256(await readFile(join(d,"specifications/workshop-1.0.0-x86_64-linux.gemspec"))),facts.gemSpec);
			await missing(join(d,"cache",s.file));observed=run(ruby,[client],d,{...env,GEM_HOME: d,GEM_PATH: d});
		}
		assert.equal(observed,s.output);return observed;
	};
	const cold=await invoke(a);await rename(a,b);await missing(a);const moved=await invoke(b);
	return {receipt: facts.receipt,archive: facts.archive.sha256,installedFiles: facts.files,interpreter: tools[lane],client: sha256(source),cold,moved};
}
for(const lane of Object.keys(stationLanes))
{
	const upload=origin.uploads[lane];
	records[lane]=await withBoundedCandidateArchive(upload,null,256,async root=>{
		const original=await openStationOriginals(root,lane,inputs[lane],origin,ruby),fresh={},facts={};
		assert.deepEqual(tools,original.tools);
		for(const route of ["ordinary","reviewed"])
{
			const dir=await mkdtemp(join(tmpdir(),"lb-station-reinstall-"));
			try
{facts[route]=original.opened[route].facts;fresh[route]=await reinstall(lane,root,route,dir,original.opened[route]);}
			finally
{await rm(dir,{recursive: true});}
}
		return {upload: {id: upload.id,digest: upload.digest,bytes: upload.size_in_bytes},comparison: original.comparison,originals: original.originals,facts,fresh};
	});
	console.log(lane+": both Station originals authenticated and both public callers passed cold and relocated");
}
const report=canonicalJson({schemaVersion: 1,scope: "installed-station-host-fields",candidate,producer: stationSpec.verifier,hosted: origin.hosted,comparison: origin.comparison,log: origin.log,tools,records});
assert.equal(stationReceiptKeys(JSON.parse(report)).length,4);
await writeFile(out,report,{flag: "wx"});console.log("Verified independent Station fields receipt "+sha256(report));
