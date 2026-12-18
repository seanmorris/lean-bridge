/** @file Run the original normal and shutdown callers plus an independent boundary caller on one relocated Composer installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./stock-clean-exec.mjs";
import {access,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerTools} from "./candidate-composer-install.mjs";
export const phpDialsBoundary={counts: [0,10000,10101,10101],factory: ["Dials.checked","factory"],items: [0],step: ["Dials.checkedNext","step"],units: [null,null],recovered: [0,1]};
/**
 * Compare the PHP cursor results with the original inputs.
 *
 * @param observations - Captured public client results.
 * @param inputs - Pinned source files and tool inputs.
 */
export function checkPhpDialsRuns(observations,inputs)
{
	const original={source: sha256(inputs.client),stdout: "",state: "closed"};
	assert.deepEqual(observations,{iterate: original,shutdown: original,boundary: {source: sha256(inputs.boundary),stdout: JSON.stringify(phpDialsBoundary)+"\n",state: "closed"}});
}
/**
 * Select the published Dials component and its runtime.
 *
 * @param packages - Packages supplied to the installed application.
 */
export function phpDialsPackage(packages)
{
	assert.equal(packages.length,1);const [p]=packages;
	assert.deepEqual([p.role,p.target,p.ecosystem,p.profile,p.name,p.version,p.runtimeDelivery,p.requires,p.artifacts.length],
		["component","php-native","composer","native-php-io-v1","example/dials","1.0.0","embedded",[],1]);
	const [a]=p.artifacts;assert.equal(a.path,"archives/example-dials-1.0.0-linux-x86_64.zip");assert.match(a.sha256,/^[a-f0-9]{64}$/u);assert.ok(a.bytes>0);
	return {package: p};
}
/**
 * Install the Dials packages and exercise the public PHP cursor.
 *
 * @param handoff - Release handoff for the downstream application.
 * @param packages - Packages supplied to the installed application.
 * @param inputs - Pinned source files and tool inputs.
 * @param ir - Public binding IR for this author route.
 * @param ev - Elaboration evidence for the public declarations.
 */
export async function installPhpDials(handoff,packages,inputs,ir,ev)
{
	const {package: p}=phpDialsPackage(packages),scratch=await mkdtemp(join(tmpdir(),"php-dials-"));
	try
	{
		const build=join(scratch,"build"),project=join(build,"source"),app=join(scratch,"app"),moved=join(app,"installed");
		await mkdir(project,{recursive: true});await mkdir(app);
		const tools=await composerTools(process.env),php=await realpath(process.env.LEAN_BRIDGE_PHP);
		const {installPhpIOComponents}=await inputs.load("tests/helpers/php-io-install.mjs");
		const {vendor}=await installPhpIOComponents(build,project,moved,[handoff]);await rm(build,{recursive: true});
		const prefix=join(vendor,p.name),inside=n=>readFile(join(prefix,n)),outer=n=>readFile(join(moved,n));
		assert.deepEqual(JSON.parse(await outer("composer.json")).require,{"example/dials": "1.0.0"});
		const resolved=JSON.parse(await outer("composer.lock")).packages.map(({name,version,dist})=>({name,version,shasum: dist.shasum})).sort((a,b)=>a.name.localeCompare(b.name,"en"));
		assert.deepEqual(resolved.map(v=>[v.name,v.version]),[["brick/math","1.0.0"],["example/dials","1.0.0"]]);for(const v of resolved)assert.match(v.shasum,/^[0-9a-f]{40}$/u);
		const inner=await inside("lean-bridge/package-receipt.json"),m=JSON.parse(inner),api=await inside("src/Api.php");
		assert.equal(inner.toString(),canonicalJson(m));assert.deepEqual([m.kind,m.profile,m.name,m.namespace,m.runtimeIdentity,m.sourceTreeSha256],["lean-bridge-native-php-io",p.profile,p.name,"LeanDials",p.runtimeIdentity,JSON.parse(ev).sourceTreeSha256]);
		assert.deepEqual(await inside("lean-bridge/binding-ir.json"),ir);assert.deepEqual(await inside("lean-bridge/elaboration.json"),ev);
		await access(join(prefix,"src/Internal/Cursor.php"));await assert.rejects(access(join(prefix,"src/Internal/Delivery.php")),{code: "ENOENT"});
		const env={HOME: app,PATH: "/no-build-or-composer-tools",LANG: "C",TMPDIR: app,LEAN_NUM_THREADS: "1"};
		const run=args=>execFileSync(php,args,{cwd: app,env,timeout: 60000,encoding: "utf8",maxBuffer: 1<<20});
		const flags=["-n",...run(["-n","-r","echo (int)extension_loaded('ffi');"])==="1"?[]:["-d","extension=ffi"],"-d","ffi.enable=1"];
		assert.equal(run([...flags,"-r","printf('%d,%d', PHP_ZTS, function_exists('pcntl_fork'));"]),"0,1");
		const observations={};
		for(const [id,code] of [["original",inputs.client],["boundary",inputs.boundary]])
		{
			const file=id+".php";await writeFile(join(app,file),code,{flag: "wx"});
			for(const mode of id==="original"?["iterate","shutdown"]:["boundary"])
			{
				await writeFile(join(app,"state"),"open");const stdout=runCleanStockApplication(php,[...flags,file,mode],{cwd: app,env,timeout: 60000,maxBuffer: 1<<20}),state=await readFile(join(app,"state"),"utf8");
				assert.equal(state,"closed");assert.equal(stdout,id==="original"?"":JSON.stringify(phpDialsBoundary)+"\n");
				observations[mode]={source: sha256(code),stdout,state};
			}
		}
		checkPhpDialsRuns(observations,inputs);
		return {tools,archive: p.artifacts[0].sha256,inner: sha256(inner),publicApi: sha256(api),resolved,observations};
	}finally
	{await rm(scratch,{recursive: true,force: true});}
}
