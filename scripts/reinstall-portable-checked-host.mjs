/** @file Re-run one stock installer without GitHub credentials, author tools or a build of Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {checkedReplayLane} from "./lib/candidate-checked-replay-lanes.mjs";
import {finLanguages} from "./lib/candidate-language-fin.mjs";
import {portableChecked,portableCheckedClient,readPortableCheckedReview} from "./lib/candidate-portable-checked.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {pythonTypingWheels} from "../tests/helpers/python-wheel-install.mjs";
import {checkPortableRecursiveResult,recursiveBoundary} from "./lib/candidate-portable-recursive.mjs";
import {aliasControlOutput,checkRustAliasRefusals} from "./lib/candidate-portable-alias-controls.mjs";
import {runNamedNestedClient} from "./lib/candidate-portable-nested-clients.mjs";
import {directPortable,portableFinBoundCallers,portableFinCaller,portableFinOutput} from "./lib/candidate-direct-fin-portable.mjs";
import {checkInstalledRustSpecializations,portableSignatureCounts,portableSignatureOutput} from "./lib/candidate-specialization-portable.mjs";

const [cwd,root,suite,profile,reviewFile,...extra]=process.argv.slice(2);
const alias=suite==="recursive-alias",recursive=alias||suite==="recursive",nested=suite==="nested-records",mode=reviewFile,route=extra[0];
const fin=suite==="direct-fin",special=suite==="specializations";assert.ok(!(fin||special)||reviewFile===undefined);
assert.ok((nested?extra.length===1&&["ordinary","reviewed"].includes(route)&&["full","result-only"].includes(mode):!extra.length) && (nested||recursive||fin||special||Object.hasOwn(portableChecked,suite)) && Object.hasOwn(finLanguages,profile));
const consumers="tests/fixtures/structured-callable-consumers/";
const load=p=>import(pathToFileURL(join(cwd,p))),lane=special?{packageName: "specialized",source: (host,ext)=>"tests/fixtures/specialization-consumers/"+host+"."+ext,bounds: ext=>"scripts/fixtures/candidate-specializations/portable."+ext}:fin?{packageName: "native-fin",bounds: ext=>"tests/fixtures/candidate-direct-fin/bounds."+ext}:nested?{
		packageName: "nestedcheckedrecords"
		, source: (host,ext)=>"tests/fixtures/nested-checked-record-consumers/"+host+"."+ext
		, bounds: ext=>"scripts/fixtures/candidate-nested-values/values."+ext
}:recursive?{
		packageName: "structured-api"
		, source: (host,ext)=>consumers+host+"-recursive."+ext
		, bounds: ext=>alias?"scripts/fixtures/candidate-portable-alias/controls."+ext:"scripts/fixtures/candidate-portable-recursive/bounds."+ext
}:checkedReplayLane(suite,await readPortableCheckedReview(suite,reviewFile)),{ext,target}=finLanguages[profile];
const source=fin?Buffer.from(await portableFinCaller(cwd,load,profile)):await readFile(join(cwd,lane.source(profile,ext))),bounds=await readFile(new URL("../"+lane.bounds(ext),import.meta.url));
if(fin)assert.equal(sha256(bounds),portableFinBoundCallers[profile]);
const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
const matches=receipt.packages.filter(p=>p.target===target);assert.equal(matches.length,1);const [pkg]=matches;
assert.deepEqual([pkg.name,pkg.version],[lane.packageName,"1.0.0"]);
const env=process.env,record=JSON.parse(await readFile(join(root,"vendor/dependencies.json"))),deps={record,path: join(root,"vendor",record.archive)};
const toolVersion=(path)=>execFileSync(path,["--version"],{encoding: "utf8"}).trim();
const floors=profile==="python"?JSON.parse(env.LEAN_BRIDGE_COLLECTION_PYTHONS):[undefined];
if(profile==="python")assert.deepEqual(floors.map(toolVersion),["Python 3.11.18","Python 3.12.16"]);
if(profile==="ruby")assert.match(toolVersion(env.LEAN_BRIDGE_RUBY),/^ruby 3\.3\.12 /u);
if(profile==="rust")
{assert.match(toolVersion(env.LEAN_BRIDGE_CARGO),/^cargo 1\.90\.0 /u);assert.match(toolVersion(env.LEAN_BRIDGE_RUSTC),/^rustc 1\.90\.0 /u);}
const scratch=await mkdtemp(join(tmpdir(),"lb-checked-client-")),runs=[];
try
{
	if(profile==="python")
	{
		const version="4.16.0",archive="typing_extensions-"+version+"-py3-none-any.whl",original=join(root,archive);
		env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=scratch;
		const wheel=await readFile(original).catch(error=>{if(error.code!=="ENOENT")throw error;return null;});
		if(wheel)
		{
			assert.equal(sha256(wheel),pythonTypingWheels[version]);await mkdir(join(scratch,version));await copyFile(original,join(scratch,version,archive));
		}
	}
	const supportFile=profile+"-values."+ext;
	const policy=special?{module: "lean_specialized",resolvePython: true,success: "specialization-ok",checks: portableSignatureCounts[profile],boundary: portableSignatureOutput,checkInstalledRust: checkInstalledRustSpecializations}:recursive?{
		module: "lean_structured"
		, resolvePython: true
		, parseResult: out=>checkPortableRecursiveResult(profile,out)
		, support: profile==="rust"?{}:{[supportFile]: await readFile(join(cwd,consumers,supportFile))}
		, boundary: alias?aliasControlOutput(profile):recursiveBoundary
		, ...alias?{checkInstalledRust: checkRustAliasRefusals}:{}
		, success: "recursive-rust-ok"
		, checks: 2349
	}:nested?null:fin?{module: "lean_native_fin",resolvePython: true,success: profile+"-fin-ok",checks: directPortable[profile].checks,boundary: portableFinOutput}:portableCheckedClient(suite,profile);
	for(const python of floors)
	{
		const options={profile,load,handoff,pkg,source,bounds,env,python,deps};
		if((fin||special)&&profile==="rust"&&env.LEAN_BRIDGE_SCRIPTING_RUNNER_JSON)options.runInstalled=(await import("./lib/native-consumer-binary.mjs")).runNativeConsumerBinary;
		runs.push(nested?await runNamedNestedClient({...options,mode,route}):await runLanguageFinClient({...options,requestName: lane.packageName,policy}));
	}
}
finally
{await rm(scratch,{recursive: true});}
process.stdout.write(canonicalJson(profile==="python"?runs:runs[0]));
