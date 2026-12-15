/** @file Link only with shipped SDK metadata; physically move the unchanged app and reoccupy its old prefix with the other authentic SDK. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {deploymentFileHash as hash} from "./lib/candidate-deployment-digest.mjs";
import {installWitSdk} from "./lib/successor-wit-install.mjs";
import {selectWitProduct,witRoutes,witReference} from "./lib/successor-wit-fixtures.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [suite,folder,dest,mode,...rest]=process.argv.slice(2);
const witProduct=selectWitProduct(process.env.LEAN_BRIDGE_WIT_EVIDENCE_REVISION);
assert.ok(dest && !rest.length && (!mode || mode==="--deduplicated"),"Expected suite, evidence folder and new output file");
const root=resolve(folder),ref=await witReference(suite),comparison=JSON.parse(await readFile(join(root,"comparison.json")));
assert.deepEqual([comparison.suite,comparison.product,comparison.rows.map(r=>r.route)],[suite,witProduct,witRoutes]);
assert.match(comparison.verifier,/^[0-9a-f]{40}$/u);
const off={LANG: "C",LC_ALL: "C",PATH: "/unavailable",RAYON_NUM_THREADS: "1"},build={...off,PATH: "/usr/bin:/bin"};
const run=(cmd,args,cwd,env=build)=>execFileSync(cmd,args,{cwd,env,encoding: "utf8",timeout: 180000,maxBuffer: 4<<20});
const tool=(cmd,args)=>run(cmd,args,root).trim().split("\n")[0];
const host={libc: tool("/usr/bin/getconf",["GNU_LIBC_VERSION"]),cc: tool("/usr/bin/cc",["--version"]),pkgConfig: tool("/usr/bin/pkg-config",["--version"])};
const trials=[];
for(const pass of ["first","second"])
{
	const folder=join(root,pass),scratch=await realpath(await mkdtemp(join(tmpdir(),"stock-wit-")));
	try
	{
		checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),ref.options[3]);
		const reports=JSON.parse(await readFile(join(folder,"report.json"))).reports;
		assert.deepEqual(reports.map(r=>r.path),witRoutes);
		const cwd=join(scratch,"consumer"),prefix=join(scratch,"original"),moved=join(scratch,"relocated sdk");
		await mkdir(cwd);const originals=[];
		for(const [i,route] of witRoutes.entries())
		{
			const dir=join(folder,route),artifactRoot=join(mode==="--deduplicated"?join(root,"first",route):dir,"handoff");
			originals.push(await installWitSdk({suite,ref,row: ref.rows[i],built: comparison.rows[i],report: reports[i],dir,artifactRoot,sdk: join(scratch,route),repair: witProduct===workshopPackageProduct}));
		}
		const [a,b]=originals;assert.notEqual(a.built.archive.sha256,b.built.archive.sha256);
		for(const [i,current] of originals.entries())
		{
			const {sdk,name,caller,libraries,expected,built}=current,other=originals[1-i];
			await rename(sdk,prefix);await mkdir(join(prefix,"bin"),{recursive: true});
			const flagsText=run("/usr/bin/pkg-config",["--cflags","--libs",name+"-wit"],cwd,{...build,PKG_CONFIG_LIBDIR: join(prefix,"lib/pkgconfig")});
			const flags=JSON.parse(run("/usr/bin/python3",["-c","import json,shlex,sys;print(json.dumps(shlex.split(sys.argv[1])))",flagsText],cwd));
			await writeFile(join(cwd,"caller.c"),caller,{flag: "wx"});
			run("/usr/bin/cc",["-std=c11","-Wall","-Wextra","-Werror","-UNDEBUG","caller.c",...flags,"-o",join(prefix,"bin/consumer")],cwd);
			await rm(join(cwd,"caller.c"));
			const binary=await hash(join(prefix,"bin/consumer")),stages=[];
			const exercise=async(stage,location)=>{
				const exe=join(location,"bin/consumer");assert.equal(await hash(exe),binary);
				const elf=run("/usr/bin/readelf",["-dW",exe],cwd,off);
				const paths=[...elf.matchAll(/\((?:RPATH|RUNPATH)\)[^\n]*\[([^\]]*)\]/gu)].map(m=>m[1]);
				assert.deepEqual(paths,["$ORIGIN/../lib"]);
				const stdout=run(exe,[],cwd,off);
				let result;
				if(suite==="wit-callables")
				{
					const m=/^callable-wit-ok:(\d+)\n$/u.exec(stdout);assert.ok(m,stdout);result={checks: Number(m[1])};
				}
				else result=JSON.parse(stdout);
				const reported=result.loadedLibraries??result.libraries;delete result.libraries;delete result.loadedLibraries;
				assert.deepEqual(result,expected);const trace=run("/lib64/ld-linux-x86-64.so.2",["--list",exe],cwd,off);
				const matches=[...trace.matchAll(/^\s*(\S+) => (.+?) \(0x[\da-f]+\)\s*$/gmu)],selected={};
				for(const [path,expectedHash] of Object.entries(libraries))
				{
					const lib=basename(path),entries=matches.filter(m=>m[1]===lib);assert.equal(entries.length,1,lib);
					const actual=await realpath(entries[0][2]);
					assert.equal(actual,join(location,path),"Foreign SDK supplied "+lib+" during "+stage);
					if(reported)
					{
						const found=reported.filter(p=>basename(p)===lib);assert.equal(found.length,1,lib);assert.equal(await realpath(found[0]),actual);
					}
					const digest=await hash(actual);assert.equal(digest,expectedHash);selected[relative(location,actual)]=digest;
				}
				stages.push({stage,checks: result.checks,observation: sha256(canonicalJson(result)),runpath: paths[0],selected});
			};
			await exercise("installed",prefix);await rename(prefix,moved);await exercise("relocated",moved);
			await rename(other.sdk,prefix);await exercise("reoccupied",moved);await rename(prefix,other.sdk);
			await rm(join(moved,"bin/consumer"));await rename(moved,sdk);
			trials.push({pass,route: built.route,receipt: built.receipt,archive: built.archive.sha256,decoy: other.built.archive.sha256,binary,caller: built.caller,stages});
			console.log([suite,pass,built.route].join("/")+": "+expected.checks+" checks at each of three locations; all six libraries matched");
		}
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
}
await writeFile(resolve(dest),canonicalJson({schemaVersion: 1,suite,product: witProduct,verifier: comparison.verifier,host,trials}),{flag: "wx"});
