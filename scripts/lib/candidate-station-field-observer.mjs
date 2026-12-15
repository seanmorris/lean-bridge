/** @file Intercept only tool boundaries in the unmodified test. All package builds and public calls remain real. */
import assert from "node:assert/strict";
import {copyFile,lstat,mkdir,readFile,realpath,rename,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {stationArchive,checkStationInstall} from "./candidate-station-field-archives.mjs";
import {stationLanes} from "./candidate-station-fields.mjs";
const missing=p=>assert.rejects(lstat(p),{code: "ENOENT"});
const save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const pathFor=(lane,cwd,route)=>lane==="php"?join(cwd,route+"-install","deployed"):join(cwd,route+"-installed");
/**
 * Record the tools used to build and run the Station field application.
 *
 * @param options - Station target, host tools and capture hooks.
 * @param options.run - Execute and record the requested command.
 * @param options.retain - Retain the observed artifacts for replay.
 * @param options.lane - Target-specific installation and verification settings.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.trial - Selected application trial.
 * @param options.temporary - Temporary directory for the isolated application.
 * @param options.ruby - Ruby executable for this trial.
 * @param options.php - PHP interpreter used by the consumer.
 */
export function observeStationTools({run,retain,lane,inputs,trial,temporary,ruby,php})
{
	const s=stationLanes[lane],phpLane=lane==="php",records={};
	/**
	 * Capture the Station field tool invocation before forwarding it to the runner.
	 *
	 * @param cmd - Executable requested by the original trial.
	 * @param args - Arguments passed to the executable.
	 * @param cwd - Trial working directory.
	 * @param env - Environment of the child process.
	 * @param more - Additional runner options.
	 */
	return async function observed(cmd,args,cwd,env,...more){
		const call=(opts=args,where=cwd,e=env)=>run(cmd,opts,where,e,...more);
		if(cmd===process.execPath&&args[1]==="build")
		{
			const author=args[args.indexOf("--project")+1],out=args[args.indexOf("--output")+1],route=basename(author).split("-")[0];
			assert.ok(["ordinary","reviewed"].includes(route));assert.equal(dirname(cwd),temporary);assert.ok(basename(cwd).startsWith(lane+"-host-record-"));
			assert.equal(author,join(cwd,route+(phpLane?"-project":"-author")));assert.equal(args[0],join(cwd,"author/node_modules/.bin/lean-bridge"));
			assert.equal(args[args.indexOf("--target")+1],s.target);await missing(out);
			if(out===join(cwd,"no-release"))
			{assert.equal(route,"reviewed");assert.ok(records[route]);return call([...args,"--no-cache"]);}
			assert.equal(out,join(cwd,route+(phpLane?"-out":"-built")));assert.ok(!records[route]);const dir=join(trial,route);await mkdir(dir);
			if(route==="reviewed")
			{
				const f=join(author,"public.binding-ir.json"),raw=await readFile(f);assert.equal(sha256(raw),inputs.reviewedInput);
				await copyFile(f,join(dir,"public.binding-ir.json"));
			}
			const result=await call([...args,"--no-cache"]);await retain(out,join(dir,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(out,f),join(dir,f));
			const {files,facts}=await stationArchive(lane,dir,route,inputs,ruby);records[route]={author,out,files,facts,base: cwd,dir};return result;
		}
		const app=phpLane?"client.php":"consumer.rb";
		if(cmd!==(phpLane?php:ruby)||!args.includes(app))return call();
		const route=Object.keys(records).find(r=>cwd===pathFor(lane,records[r].base,r));assert.ok(route,"unexpected installed caller cwd");
		const {author,out,files,facts,dir,base}=records[route];await missing(author);await missing(out);
		assert.equal(env.PATH,phpLane?"/unavailable":"/no-tools");
		const checkCaller=async d=>assert.equal(sha256(await readFile(join(d,app))),inputs.clients[s.host].sha256);
		const packageDir=d=>phpLane?join(d,"vendor/lean-bridge/workshop"):join(d,"gems/workshop-1.0.0-x86_64-linux");
		await checkCaller(cwd);assert.equal(await checkStationInstall(packageDir(cwd),files),facts.files);
		if(phpLane)
		{assert.equal(args.at(-1),join(cwd,"vendor/autoload.php"));await missing(join(dirname(cwd),"client"));}
		else
		{
			assert.deepEqual([env.GEM_HOME,env.GEM_PATH],[cwd,cwd]);await missing(join(base,s.file));await missing(join(cwd,"cache",s.file));
			await missing(join(base,route+"-restored"));
			assert.equal(sha256(await readFile(join(cwd,"specifications/workshop-1.0.0-x86_64-linux.gemspec"))),facts.gemSpec);
		}
		const first=await call();assert.equal(first,s.output);
		const moved=cwd+"-second-location";await missing(moved);await rename(cwd,moved);
		try
		{
			await missing(cwd);await checkCaller(moved);assert.equal(await checkStationInstall(packageDir(moved),files),facts.files);
			const opts=phpLane?[...args.slice(0,-1),join(moved,"vendor/autoload.php")]:args;
			const iso=phpLane?{...env,TMPDIR: moved}:{...env,GEM_PATH: moved,GEM_HOME: moved};
			const second=await call(opts,moved,iso);assert.equal(second,first);
			await save(join(dir,"installed.json"),{
				route
				, facts
				, client: inputs.clients[s.host].sha256
				, interpreter: sha256(await readFile(await realpath(cmd)))
				, first
				, second
				, sourceRemoved: true
				, producerRemoved: true
				, previousInstallAbsent: true
				, installedFiles: facts.files});
		}finally
		{await rename(moved,cwd);}
		return first;
	};
}
