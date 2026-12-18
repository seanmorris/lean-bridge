/** @file Run the immutable collection caller against only the named wheel or gem before and after relocation. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {copyFile,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {verifyNativeFiles} from "../src/build/native-artifacts.mjs";
import {runFinContainerEdgeRuby,installFinContainerEdgeRuby} from "../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {installPythonWheel} from "../tests/helpers/python-wheel-install.mjs";
import {installNamedReleaseGem} from "./lib/successor-scripting-null-install.mjs";
const [dir,host,version,cmd,extra,...rest]=process.argv.slice(2),py=host==="python",pkg="collections-api";
assert.ok(!rest.length&&(py?["3.11.18","3.12.16"].includes(version):host==="ruby"&&version==="3.3.12"));
const {row,source,index}=JSON.parse(readFileSync(0,"utf8")),[report]=JSON.parse(await readFile(join(dir,"../report.json"))).reports.filter(x=>x.path===row.path);
assert.equal(sha256(source),row.calls[index].source);
const tool=execFileSync(cmd,["--version"],{encoding: "utf8"}).trim(),root=await mkdtemp(join(tmpdir(),"lb-collection-scripted-"));
const initial=join(root,"initial"),moved=join(root,"moved"),app=join(root,"application"),feed=join(root,"feed"),stages=[];let result;
try
{
	for(const p of [initial,app,feed])await mkdir(p);
	const caller="consumer."+(py?"py":"rb"),file=join(feed,basename(row.archive.path));await writeFile(join(app,caller),source,{flag: "wx"});
	await copyFile(join(dir,"handoff",row.archive.path),file);assert.equal(sha256(await readFile(file)),row.archive.sha256);
	const install=py?await installPythonWheel({root: initial,archive: file,python: cmd,typingVersion: extra,requestName: pkg})
		:await installFinContainerEdgeRuby({root: initial,archive: file,command: cmd,gemCommand: extra,archiveSha256: row.archive.sha256,installByName: installNamedReleaseGem.bind(null,pkg)});
	await rm(feed,{recursive: true});
	for(const relocated of [false,true])
	{
		if(relocated)await rename(initial,moved);const at=relocated?moved:initial;let inner,observation;
		if(py)
		{
			assert.equal(tool,"Python "+version);assert.equal(install.python,version);
			const hosted=report.installations[index];assert.deepEqual([install.python,install.requires,install.dependency?.sha256??null],[hosted.python,hosted.requires,hosted.dependency?.sha256??null]);
			const prefix=join(at,"venv"),site=join(prefix,"lib/python"+version.split(".").slice(0,2).join(".")+"/site-packages");
			const run=(...args)=>runCleanStockApplication(join(prefix,"bin/python"),["-I","-B",...args],{cwd: app,env: {PATH: "/no-publisher-tools"},encoding: "utf8",timeout: 180000});
			assert.deepEqual(JSON.parse(run("-c","import lean_collections,sys,json;print(json.dumps([sys.prefix,lean_collections.__file__]))")),[prefix,join(site,"lean_collections/__init__.py")]);
			const raw=await readFile(join(site,"lean_collections/lean_bridge/package-receipt.json"));inner=sha256(raw);const {files}=JSON.parse(raw);await verifyNativeFiles(site,files);
			observation=JSON.parse(run(caller));assert.deepEqual(observation,hosted.public);await verifyNativeFiles(site,files);
		}
		else
		{
			assert.ok(tool.startsWith("ruby "+version+" "));const ctx={...install.context,gems: join(at,"gems")};
			const o=await runFinContainerEdgeRuby(ctx,[caller],app);assert.equal(o.stderr,"");const {gem_root: gemRoot,api,ruby,...values}=JSON.parse(o.stdout);
			assert.deepEqual([gemRoot,api,ruby],[join(ctx.gems,"gems",ctx.fullName),join(gemRoot,"lib/lean_bridge/collections.rb"),tool]);
			assert.deepEqual(values,{checks: report.checks,calls: report.calls,rejected: report.rejected,primitives: report.primitives,record_types: report.recordTypes,native_libraries: report.nativeLibraries});
			observation=values;inner=sha256(ctx.receiptBytes);
		}
		assert.equal(inner,row.inner);stages.push({relocated,inner,observation: sha256(canonicalJson(observation))});
	}
	result={archive: row.archive.sha256,caller: sha256(source),tool,interpreter: sha256(await readFile(cmd)),version,...py?{requires: install.requires}:{},resolution: install.resolution,stages};
}
finally
{await rm(root,{recursive: true});}
process.stdout.write(canonicalJson(result));
