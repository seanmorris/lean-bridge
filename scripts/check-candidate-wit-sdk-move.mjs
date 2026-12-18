/** @file Run original WIT host callers against authenticated SDKs before a move, after a move, and with the old prefix reoccupied. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,readdir,realpath,rename,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {deploymentFileHash} from "./lib/candidate-deployment-digest.mjs";
import {witCompoundConsumer} from "../tests/helpers/wit-compound-fixture.mjs";
import {witCollectionConsumer} from "../tests/helpers/wit-collection-fixture.mjs";

const repo=fileURLToPath(new URL("../",import.meta.url)),evidence=join(repo,"docs/evidence/candidate-226b7fe8");
const ledger=JSON.parse(await readFile(join(evidence,"ledger.json")));
const ids=["native-wit-callables","native-wit-structured-callables","native-wit-compounds","wit-collections"];
const args=process.argv.slice(2);assert.equal(args.length,ids.length,"Supply original uploads in order: "+ids.join(", "));
const digest=b=>createHash("sha256").update(b).digest("hex"),routes=["ordinary-source","reviewed-ir"];
const off={LANG: "C",LC_ALL: "C",PATH: "/unavailable",RAYON_NUM_THREADS: "1"},build={...off,PATH: "/usr/bin:/bin"};
const run=(cmd,params,cwd,env=build)=>execFileSync(cmd,params,{cwd,env,encoding: "utf8",maxBuffer: 4<<20,timeout: 120000});
const tool=(cmd,params)=>run(cmd,params,repo).trim().split("\n")[0];
const host={libc: tool("/usr/bin/getconf",["GNU_LIBC_VERSION"]),cc: tool("/usr/bin/cc",["--version"]),pkgConfig: tool("/usr/bin/pkg-config",["--version"])},suites={};
for(const [i,id] of ids.entries())
{
	const zip=resolve(args[i]),pin=id==="wit-collections"?ledger.componentFieldCorpus[id]:ledger.witCorpus[id.slice(7)];
	const raw=await readFile(join(evidence,id+".json"));assert.equal(digest(raw),pin.sha256);
	const origin=JSON.parse(raw);assert.equal(origin.candidate,ledger.candidate);
	assert.equal(origin.hosted.digest,pin.digest);assert.equal(origin.hosted.upload,pin.upload);
	assert.equal((await stat(zip)).size,origin.hosted.bytes);assert.equal("sha256:"+await deploymentFileHash(zip),pin.digest);
	const member=(path,hash)=>{
		const data=execFileSync("/usr/bin/unzip",["-p",zip,path],{maxBuffer: 80<<20});
		assert.equal(digest(data),hash,path);return data;
	};
	const reports=["first","second"].map(p=>JSON.parse(member(p+"/report.json",origin.originals[p].report)).reports);
	const rows=origin.rows??origin.routes;assert.deepEqual(rows.map(r=>r.path),routes);
	const root=await mkdtemp(join(tmpdir(),"wit-sdk-move-")),trials=[];
	try
	{
		const cwd=join(root,"consumer-cwd");await mkdir(cwd);const originals=[];
		for(const [j,row] of rows.entries())
		{
			const route=row.path;const receipts=["first","second"].map(p=>JSON.parse(member(p+"/"+route+"/handoff/package-set-receipt.json",row.receipt)));
			assert.deepEqual(receipts[0],receipts[1]);const [pkg]=receipts[0].packages;
			assert.deepEqual(pkg.artifacts,[row.archive]);assert.equal(pkg.runtimeIdentity,row.runtime);
			for(const report of reports)
			{
				const hosted=report.find(r=>r.path===route);assert.deepEqual(hosted.packages,[pkg]);assert.equal(hosted.receiptSha256,row.receipt);
			}
			const first="first/"+route+"/",stem=pkg.name+"-"+pkg.version+"-wit-wasi",sdk=join(root,String(j));
			await mkdir(sdk);
			const archive=member(first+"handoff/"+row.archive.path,row.archive.sha256);assert.equal(archive.length,row.archive.bytes);
			const tar=join(root,"input.tar.gz");await writeFile(tar,archive);
			run("/usr/bin/tar",["-xzf",tar,"--no-same-owner","--no-same-permissions"],sdk);await rm(tar);
			assert.deepEqual(await readdir(sdk),[stem]);const unpacked=join(sdk,stem);
			const manifest=await readFile(join(unpacked,"lean-bridge-package.json"));assert.equal(digest(manifest),row.inner);
			const m=JSON.parse(manifest);assert.equal(m.componentSha256,row.component);assert.equal(m.runtimeIdentity,row.runtime);
			const pc="lib/pkgconfig/"+pkg.name+"-wit.pc";assert.equal(await deploymentFileHash(join(unpacked,pc)),m.files[pc].sha256);
			for(const [key,hash] of Object.entries(row.facts.libraries))
			{
				assert.match(key,/^lib\/[\w.-]+\.so(?:\.\d+)*$/u);assert.equal(await deploymentFileHash(join(unpacked,key)),hash);
			}
			const caller=id==="wit-collections"?await witCollectionConsumer():id==="native-wit-compounds"?await witCompoundConsumer():member(first+"consumer.c",row.facts.caller);
			assert.equal(digest(caller),row.facts.caller);const hosted=reports[0].find(r=>r.path===route);
			const expected=structuredClone(hosted.result??hosted.observation??{checks: hosted.checks});
			delete expected.loadedLibraries;delete expected.libraries;assert.equal(expected.checks,row.facts.checks);
			originals.push({row,name: pkg.name,pc,unpacked,caller,expected});
		}
		for(const [j,current] of originals.entries())
		{
			const other=originals[1-j],prefix=join(root,"original"),moved=join(root,"relocated"),{row,pc,name,caller,expected}=current;
			await rename(current.unpacked,prefix);await mkdir(join(prefix,"bin"),{recursive: true});
			const source=join(root,"client.c");await writeFile(source,caller);
			const originalPC=await readFile(join(prefix,pc),"utf8"),entry="-Wl,-rpath,${libdir}";
			assert.equal(originalPC.split(entry).length,2);const controlPC=join(prefix,"lib/pkgconfig/control.pc");
			// The alternate .pc file is a disposable verifier control, not part of either authenticated SDK.
			await writeFile(controlPC,originalPC.replace(entry,"-Wl,-rpath,$ORIGIN/../lib"),{flag: "wx"});
			for(const [app,query] of [["stock",name+"-wit"],["control","control"]])
			{
				const flags=run("/usr/bin/pkg-config",["--cflags","--libs",query],cwd,{...build,PKG_CONFIG_LIBDIR: join(prefix,"lib/pkgconfig")}).trim().split(/\s+/u);
				run("/usr/bin/cc",["-std=c11","-Wall","-Wextra","-Werror","-UNDEBUG",source,...flags,"-o",join(prefix,"bin",app)],cwd);
			}
			await rm(controlPC);await rm(source);const bins=["stock","control"];
			const hashes=async(p)=>Promise.all(bins.map(b=>deploymentFileHash(join(p,"bin",b))));
			const before=await hashes(prefix);
			const observe=async(p,app,foreign)=>{
				const exe=join(p,"bin",app),elf=run("/usr/bin/readelf",["-dW",exe],cwd,off);
				const paths=[...elf.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1].replaceAll(root,"<trial>"));
				const x=spawnSync(exe,[],{cwd,env: off,encoding: "utf8",timeout: 120000,maxBuffer: 4<<20});
				assert.ifError(x.error);assert.equal(x.signal,null,x.stderr);
				if(x.status!==0)
				{
					assert.equal(x.status,127,x.stderr);assert.equal(x.stdout,"");
					const m=/error while loading shared libraries: ([\w.-]+): cannot open shared object file/u.exec(x.stderr);
					assert.ok(m,x.stderr);assert.ok(Object.hasOwn(row.facts.libraries,"lib/"+m[1]));
					return {outcome: "missing-library",missing: m[1],paths};
				}
				let value;
				if(id==="native-wit-callables")
				{
					const m=/^callable-wit-ok:(\d+)\n$/u.exec(x.stdout);assert.ok(m,x.stdout);value={checks: Number(m[1])};
				}
				else value=JSON.parse(x.stdout);
				const reported=value.loadedLibraries??value.libraries;delete value.loadedLibraries;delete value.libraries;
				assert.deepEqual(value,expected);
				const trace=run("/lib64/ld-linux-x86-64.so.2",["--list",exe],cwd,off);
				const loaded=new Map([...trace.matchAll(/^\s*(\S+) => (\S+) \(/gmu)].map(m=>[m[1],m[2]]));
				const found=new Set(),observed={};
				for(const key of Object.keys(row.facts.libraries))
				{
					const loc=await realpath(loaded.get(basename(key)));
					const provider=loc===join(p,key)?current:foreign&&loc===join(prefix,key)?other:null;assert.ok(provider,loc);
					if(reported)
					{
						const match=reported.find(s=>basename(s)===basename(key));assert.ok(match,key);assert.equal(await realpath(match),loc);
					}
					const hash=await deploymentFileHash(loc);assert.equal(hash,provider.row.facts.libraries[key],key);
					found.add(provider.row.path);observed[key]=hash;
				}
				assert.equal(found.size,1,"mixed SDK");const [selectedRoute]=found;
				return {outcome: selectedRoute===row.path?"matched":"wrong-sdk",selectedRoute,checks: value.checks,librarySet: digest(JSON.stringify(observed)),paths};
			};
			const stage=async(p,foreign)=>({stock: await observe(p,"stock",foreign),control: await observe(p,"control",foreign)});
			const installed=await stage(prefix,false);assert.equal(installed.stock.outcome,"matched");assert.equal(installed.control.outcome,"matched");
			await rename(prefix,moved);assert.deepEqual(await hashes(moved),before);const relocated=await stage(moved,false);
			await rename(other.unpacked,prefix);const reoccupied=await stage(moved,true);
			assert.deepEqual(await hashes(moved),before);await rename(prefix,other.unpacked);
			await rm(join(moved,"bin/stock"));await rm(join(moved,"bin/control"));await rename(moved,current.unpacked);
			trials.push({route: row.path,archive: row.archive.sha256,caller: row.facts.caller,receipt: row.receipt,unchangedBinaries: true,installed,relocated,reoccupied});
			console.error(id+"/"+row.path+": stock "+relocated.stock.outcome+" / "+reoccupied.stock.outcome+"; control "+relocated.control.outcome+" / "+reoccupied.control.outcome);
		}
		suites[id]={upload: pin.digest,trials};
	}
	finally
	{
		await rm(root,{recursive: true,force: true});
	}
}
console.log(JSON.stringify({schemaVersion: 1,scope: "native-wit-default-sdk-relocation",candidate: ledger.candidate,host,suites},null,2));
if(Object.values(suites).some(s=>s.trials.some(t=>t.relocated.stock.outcome!=="matched"||t.reoccupied.stock.outcome!=="matched")))process.exitCode=2;
