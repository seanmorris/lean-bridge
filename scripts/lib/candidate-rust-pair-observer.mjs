/** @file Observe the frozen Rust test at its build, install and process boundaries without replacing its caller. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {copyFile,lstat,mkdir,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {openRustPairHandoff,pairRoutes,rustPairRegistry} from "./candidate-rust-pair-archives.mjs";
import {rustPairOrders,rustPairOutput} from "./candidate-rust-pair-inputs.mjs";
const absent=p=>assert.rejects(lstat(p),{code: "ENOENT"}),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
/**
 * Observe a Rust pair trial and its installed application.
 *
 * @param options - Rust trial inputs and command hooks.
 * @param options.run - Execute and record the requested command.
 * @param options.install - Install and check the prepared package.
 * @param options.inputs - Pinned source files and tool inputs.
 * @param options.trial - Selected application trial.
 * @param options.temporary - Temporary directory for the isolated application.
 */
export function observeRustPair({run,install,inputs,trial,temporary})
{
	const builds={},apps=new Map(),cargoSites=new Map();
	/**
	 * Capture the Rust pair tool invocation before forwarding it to the runner.
	 *
	 * @param cmd - Executable requested by the original trial.
	 * @param args - Arguments passed to the executable.
	 * @param cwd - Trial working directory.
	 * @param env - Environment of the child process.
	 * @param rest - Additional runner options.
	 */
	async function invoke(cmd,args,cwd,env,...rest)
	{
		if(cmd===process.execPath&&args[1]==="build")
		{
			const author=args[args.indexOf("--project")+1],out=args[args.indexOf("--output")+1],route=basename(author)==="peer-source"?"peer":basename(author);
			assert.equal(dirname(cwd),temporary);assert.match(basename(cwd),/^cargo-host-record-[A-Za-z0-9]+$/u);
			assert.ok(pairRoutes.includes(route));assert.equal(author,join(cwd,route==="peer"?"peer-source":route));
			assert.deepEqual(args,[join(cwd,"author/node_modules/.bin/lean-bridge"),"build","--target","cargo","--project",author,"--output",out,"--json","--progress","none"]);await absent(out);
			if(out===join(cwd,"reordered"))
			{
				assert.equal(route,"reviewed");assert.ok(builds.reviewed);
				assert.notEqual(sha256(await readFile(join(author,"records.binding-ir.json"))),inputs.reviewedInput);
				try
				{await run(cmd,[...args,"--no-cache"],cwd,env,...rest);}catch(e)
				{
					assert.match(e.message,/Reviewed API differs/u);await absent(out);await save(join(trial,"refusal.json"),{reordered: true,noRelease: true});throw e;
				}
				assert.fail("reordered reviewed API produced a release");
			}
			assert.equal(out,join(cwd,route+"-release"));assert.ok(!builds[route]);
			if(route==="reviewed")
			{
				const bytes=await readFile(join(author,"records.binding-ir.json"));assert.equal(sha256(bytes),inputs.reviewedInput);
				await writeFile(join(trial,"reviewed-input.json"),bytes,{flag: "wx"});
			}
			const rendered=await run(cmd,[...args,"--no-cache"],cwd,env,...rest);
			const ir=await readFile(join(out,"binding-ir.json")),ev=await readFile(join(out,"host-export-evidence.json"));
			const facts=await openRustPairHandoff(out,route,inputs,ir,ev);
			for(const [suffix,raw] of [["ir",ir],["elaboration",ev]])await writeFile(join(trial,route+"-"+suffix+".json"),raw,{flag: "wx"});
			for(const [f,ext] of [["package-set-receipt.json","json"],["package-set-receipt.json.sha256","sha256"]])
				await copyFile(join(out,f),join(trial,route+"-receipt."+ext),constants.COPYFILE_EXCL);
			for(const a of [facts.runtime,facts.component])
			{
				const dst=join(trial,"crates",a.sha256+".crate");
				try
				{await copyFile(join(out,a.path),dst,constants.COPYFILE_EXCL);}catch(e)
				{if(e.code!=="EEXIST")throw e;}
				assert.equal(sha256(await readFile(dst)),a.sha256);
			}
			builds[route]={out,author,root: cwd,facts};return rendered;
		}
		if(cargoSites.has(cwd))
		{
			const app=cargoSites.get(cwd);assert.equal(cmd,app.cargo);assert.deepEqual(args,["check","--locked","--offline","-j1"]);
			try
			{await run(cmd,args,cwd,env,...rest);}catch(e)
			{
				assert.match(e.message,/mismatched types/u);assert.match(e.message,/Pair<Other>/u);app.rejected=true;throw e;
			}
			assert.fail("Cargo permitted a Pair from a different host binding");
		}
		const app=apps.get(cmd);assert.ok(app,"unexpected process in frozen Rust test: "+cmd);
		const {route,root}=app,order=args[0];assert.ok(rustPairOrders.includes(order));assert.deepEqual(args,[order]);
		assert.equal(cwd,app.runtime);assert.ok(app.rejected);assert.deepEqual(env,{PATH: "/no-tools",LD_LIBRARY_PATH: "",LEAN_NUM_THREADS: "1",TMPDIR: cwd});
		for(const b of Object.values(builds))
		{await absent(b.out);await absent(b.author);}
		for(const d of [app.src,app.ce.CARGO_HOME,app.ce.CARGO_TARGET_DIR,join(app.temp,"vendor")])await absent(d);
		const binary=sha256(await readFile(cmd)),call=(bin,where)=>run(bin,args,where,{...env,HOME: where,TMPDIR: where},...rest);
		const cold=await call(cmd,cwd);assert.equal(cold,rustPairOutput(order));
		// Deploy just the binary to an empty directory. Do not carry the extracted native cache along.
		const moved=join(root,route+"-"+order+"-moved"),park=cwd+"-previous";
		await absent(park);await mkdir(moved);await rename(cwd,park);
		try
		{
			await absent(cwd);const bin=join(moved,"application");await copyFile(join(park,"application"),bin,constants.COPYFILE_EXCL);
			assert.equal(sha256(await readFile(bin)),binary);const relocated=await call(bin,moved);assert.equal(relocated,cold);
			await save(join(trial,route+"-"+order+".json"),{order,binary,graph: app.graph,client: inputs.clients.rust.sha256,cold,relocated,wrongOwnerRejected: true});
		}finally
		{await rename(park,cwd);await rm(moved,{recursive: true});}
		return cold;
	}
	/**
	 * Record the installed Rust application and execute the original checks.
	 *
	 * @param options - Inputs to the downstream package installer.
	 */
	async function installed(options)
	{
		const route=Object.keys(builds).find(k=>builds[k].out===options.out);assert.ok(["ordinary","reviewed"].includes(route));
		const {root,facts}=builds[route];assert.equal(options.root,root);assert.equal(options.peer.out,builds.peer.out);
		assert.equal(sha256(await readFile(options.source)),inputs.clients.rust.sha256);
		const app=await install(options);await absent(options.out);await absent(builds[route].author);
		assert.equal(sha256(await readFile(join(app.src,"src/main.rs"))),inputs.clients.rust.sha256);
		assert.equal(app.ce.CARGO_NET_OFFLINE,"true");assert.equal(app.ce.CARGO_BUILD_JOBS,"1");
		const metadata=JSON.parse(await run(app.cargo,["metadata","--locked","--offline","--format-version","1"],app.src,app.ce));
		const graph=rustPairRegistry(await readFile(join(app.src,"Cargo.lock")),metadata,facts,builds.peer.facts);
		const record={...app,route,root,graph,rejected: false};apps.set(app.bin,record);cargoSites.set(app.src,record);
		assert.equal(await realpath(app.bin),app.bin);return app;
	}
	return {invoke,installed};
}
