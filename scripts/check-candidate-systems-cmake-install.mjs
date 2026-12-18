/** @file Exercise the actual installed executable: exit 2 for a measured failure, 1 for invalid evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {deploymentFileHash} from "./lib/candidate-systems-cmake-install.mjs";
import {testInstalledHandoff} from "./lib/candidate-systems-install-handoff.mjs";
import {checkSystemsConsumer} from "./lib/candidate-systems-null-cells.mjs";
import {systemsHostNull} from "./lib/candidate-systems-null-packages.mjs";

const [mode,input,...args]=process.argv.slice(2);
const usage="--original ZIP_DIR OUT.json | --handoff HANDOFF TRUSTED_RECEIPT_SHA256 OUT.json";
assert.ok(input&&(mode==="--original"?args.length===1:mode==="--handoff"&&args.length===2),usage);
const dir=resolve(input),out=resolve(args.at(-1));
const version=(bin,flag)=>execFileSync("/usr/bin/"+bin,[flag],{encoding: "utf8",env: {PATH: "/usr/bin:/bin",LC_ALL: "C"}}).trim().split("\n")[0];
const toolchain={cmake: version("cmake","--version"),pkgConfig: version("pkg-config","--version"),cc: version("cc","--version"),cxx: version("c++","--version")};
let result;
if(mode==="--handoff")result={toolchain,...await testInstalledHandoff(dir,args[0])};
else
{
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/systems-host-null.json",import.meta.url));
	const original=sha256(raw);assert.equal(original,"94f3993c00d5ab406706b01712cf13beb25efdde8ab9ce4658229f31d6335a98");
	const {candidate,hosted,rows}=checkSystemsConsumer(JSON.parse(raw).report),routes={};
	for(const {route,facts,packages,sources} of rows)
	{
		const upload=hosted.uploads[route],zip=join(dir,route+".zip"),st=await lstat(zip);
		assert.ok(st.isFile());assert.equal(st.size,upload.bytes);assert.equal("sha256:"+await deploymentFileHash(zip),upload.digest);
		const dest=await mkdtemp(join(tmpdir(),"original-systems-install-"));
		try
		{
			execFileSync("/usr/bin/unzip",["-q",zip,"first/handoff/*","-d",dest]);
			const r=await testInstalledHandoff(join(dest,"first/handoff"),facts.receipt);
			for(const [id,row] of Object.entries(r.results))
			{
				const [p]=id.split("/");
				assert.equal(row.archive,packages[p].archive);
				assert.equal(row.caller,sources["tests/fixtures/host-null-consumers/"+p+"."+systemsHostNull[p].ext]);
				assert.deepEqual(row.built.selected,packages[p].libraries);
			}
			routes[route]={upload,...r};
		}
		finally
		{await rm(dest,{recursive: true,force: true});}
	}
	result={scope: "local-default-cmake-install",candidate,original,toolchain,routes,status: Object.values(routes).every(r=>r.status==="passed")?"passed":"blocked"};
}
await writeFile(out,canonicalJson(result),{flag: "wx"});
const groups=mode==="--original"?Object.values(result.routes):[result];
const cases=groups.flatMap(r=>Object.values(r.results)),passed=k=>cases.filter(r=>r[k].exit===0).length+"/"+cases.length;
const unsafe=cases.filter(r=>r.nonportableSearch).length;
console.log(result.status+": build "+passed("built")+", installed "+passed("installed")+", moved "+passed("relocated")+(unsafe?"; "+unsafe+" nonportable installed search path(s)":"")+"; "+out);
if(result.status!=="passed")process.exitCode=2;
