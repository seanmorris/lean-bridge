/** @file Reinstall the four PHP-Wasm iterator handoffs by name. A working application is not proof of reproducible archives. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {brickMathRepository,composerFileUrl} from "../tests/helpers/brick-math.mjs";
import {exerciseInstalledIOBrowser} from "../tests/helpers/php-wasm-io-installed-browser.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {installPullsNpm} from "./lib/candidate-pulls-install.mjs";
import {installZendComposerByName} from "./lib/candidate-zend-worker-deploy.mjs";
import {checkPullsReview,pullsBinding,pullsSource,pullsTrace} from "./lib/candidate-zend-pulls-check.mjs";
import {pullsInstallVerdict} from "./lib/candidate-pulls-install-verdict.mjs";

const [base,upstream,out,...options]=process.argv.slice(2);
assert.ok(base&&upstream&&out&&(options.length===0||(options.length===3&&options[0]==="--pins")),"Expected FOUR_BUILDS PHP_WASM_TARBALL NEW_REPORT [--pins MANIFEST TRUSTED_SHA256]");
const builds=await realpath(base),tarball=await realpath(upstream),dest=resolve(out),run=promisify(execFile);
const read=path=>readFile(new URL("../"+path,import.meta.url)),evidence=await read("docs/evidence/candidate-226b7fe8/zend-pulls-local.json");
assert.equal(sha256(evidence),"c2d3abd7680182507077d84841bb7fc755c8490fdcfd46e31a6d88460edb4073");
const prior=JSON.parse(evidence),routes=Object.keys(pullsSource),pins=options.length?await readFile(options[1]):null;
if(pins)assert.equal(sha256(pins),options[2],"External build manifest does not match its independently supplied digest");
const trusted=pins?JSON.parse(pins):{revision: corpusCandidate,routes: Object.fromEntries(routes.map(k=>[k,Object.fromEntries(prior.routes[k].builds.map(x=>[x.pass,x.packageSet]))]))};
assert.match(trusted.revision,/^[a-f0-9]{40}$/u);assert.deepEqual(Object.keys(trusted.routes).sort(),routes.toSorted());
for(const ids of Object.values(trusted.routes))
{assert.deepEqual(Object.keys(ids).sort(),["a","b"]);for(const id of Object.values(ids))assert.match(id,/^[a-f0-9]{64}$/u);}
const fixture=p=>read("tests/fixtures/candidate-zend-pulls/"+p),review=await fixture("public.binding-ir.json"),api=checkPullsReview(review);
const program=await fixture("consumer.php"),driver=await fixture("installed.mjs"),node=await read("tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs");
const clients={driver: sha256(driver),program: sha256(program),node: sha256(node)};assert.deepEqual(clients,prior.clients);
const tools={
	node: process.version
	, npm: (await run("npm",["--version"])).stdout.trim()
	, composer: (await run("composer",["--no-ansi","--version"])).stdout.trim().split("\n")[0]
	, chromium: (await run(await realpath(process.env.CHROMIUM_PATH),["--version"])).stdout.trim()
};
const sources={};
for(const file of ["scripts/check-candidate-zend-pulls-install.mjs","scripts/lib/candidate-pulls-install.mjs","scripts/lib/candidate-zend-worker-deploy.mjs","tests/helpers/php-wasm-io-installed-browser.mjs","tests/helpers/brick-math.mjs"])
	sources[file]=sha256(await read(file));
const reports={},dirs=new Set(),root=await mkdtemp(join(tmpdir(),"named-pulls-"));
try
{
	const space=await statfs(root);assert.ok(space.bavail*space.bsize>=1024**3,"Use a TMPDIR with at least 1 GiB available");
	for(const route of routes)for(const pass of ["a","b"])
	{
		const key=pass+"-"+route,release=await realpath(join(builds,key,"release"));assert.ok(!dirs.has(release));dirs.add(release);
		const receiptPath=join(release,"package-set-receipt.json");
		assert.equal(sha256(await readFile(receiptPath)),trusted.routes[route][pass],key);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath});
		assert.equal(result.receiptSha256,trusted.routes[route][pass]);assert.equal(receipt.source.treeSha256,pullsSource[route]);
		assert.deepEqual(receipt.profiles.map(p=>[p.id,p.bindingIrSha256]),[["php-wasm-sync-io-v1",pullsBinding]]);
		const packages={};
		const coords=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
		const rt=receipt.packages.find(p=>p.role==="runtime"),component=receipt.packages.find(p=>p.role==="component");
		for(const p of receipt.packages)
		{
			assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm","php-wasm-sync-io-v1",1]);
			assert.equal(p.ecosystem,p.role==="api"?"composer":"npm");
			assert.deepEqual(p.requires,p.role==="runtime"?[]:p.role==="component"?[coords(rt)]:[coords(rt),coords(component)]);
			assert.ok(!Object.hasOwn(packages,p.role));const [a]=p.artifacts,bytes=await readFile(join(release,a.path));
			assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);packages[p.role]={name: p.name,version: p.version,bytes,sha256: a.sha256};
		}
		assert.deepEqual(Object.keys(packages).sort(),["api","component","runtime"]);assert.equal(packages.api.name,"lean-bridge/ledger");
		const files=readClosedPackageTarGz(packages.component.bytes,{root: "package"}),io=JSON.parse(files.get("compiled/io/io-receipt.json"));
		const meta=JSON.parse(files.get("compiled/artifacts.json"));assert.deepEqual(meta.io,io);assert.equal(meta.review,route==="reviewed-ir"?review.toString():null);
		assert.deepEqual(JSON.parse(files.get("compiled/io/binding-ir.json")),api);assert.equal(io.bindingIrSha256,pullsBinding);
		assert.equal(io.runtimeIdentity,receipt.profiles[0].runtimeIdentity);assert.match(io.library,/^php8\.4-lb_wasm_io_[0-9a-f]{64}\.so$/u);
		assert.equal(sha256(files.get("compiled/io/"+io.library)),io.librarySha256);
		const work=await mkdtemp(join(root,"install-")),app=join(work,"app"),moved=join(work,"moved"),cache=join(work,"npm"),feed=join(work,"feed"),home=join(work,"home");
		try
		{
			await mkdir(app);await mkdir(cache);
			const npm=await installPullsNpm(app,cache,[packages.component,packages.runtime],tarball);
			const composer=await installZendComposerByName({app,feed,home,archives: [packages.api],brickMathRepository,composerFileUrl});
			await rename(app,moved);await rm(feed,{recursive: true});await rm(home,{recursive: true});
			for(const p of [app,cache,feed,home])await assert.rejects(lstat(p),{code: "ENOENT"});
			const host=join(moved,"node_modules/php-wasm");assert.equal(await realpath(host),host);
			await writeFile(join(moved,"installed-node.mjs"),node,{flag: "wx"});await writeFile(join(moved,"installed.mjs"),driver,{flag: "wx"});
			const runs={};
			for(const strict of [true,false])
			{
				const text=program.toString().replace("declare(strict_types=1);","declare(strict_types="+Number(strict)+");");
				assert.ok(text.includes("declare(strict_types="+Number(strict)+");"));await writeFile(join(moved,"consumer.php"),text);
				const observe=(host,mode,loading,s)=>{
					const trace=JSON.parse(s);assert.deepEqual(trace,pullsTrace);
					const id=[host,mode,loading,strict].join("/");assert.ok(!Object.hasOwn(runs,id));runs[id]=sha256(canonicalJson(trace));
				};
				for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])
				{
					const {stdout,stderr}=await run(process.execPath,["installed-node.mjs",mode,loading],{cwd: moved,env: {PATH: "/no-producer-tools"},timeout: 90000});
					assert.equal(stderr,"");observe("Node",mode,loading,stdout);
				}
				const browser=await exerciseInstalledIOBrowser({app: moved,host,t: {diagnostic: ()=>{}},checkResult: s=>assert.deepEqual(JSON.parse(s),pullsTrace)});
				for(const x of browser)observe(x.host,x.mode,x.loading,x.result);
			}
			assert.deepEqual(Object.keys(runs).sort(),prior.routes[route].configurations);
			reports[key]={route,pass,packageSet: result.receiptSha256,archives: Object.fromEntries(Object.entries(packages).map(([k,p])=>[k,p.sha256])),extension: io.librarySha256,npm,composer,runs};
			console.log(key+": 16 relocated installed calls; npm resolved the runtime and interpreter");
		}
		finally
		{await rm(work,{recursive: true,force: true});}
	}
	const verdict=pullsInstallVerdict(reports,trusted);
	await writeFile(dest,canonicalJson({schemaVersion: 1,revision: trusted.revision,pins: pins?sha256(pins):sha256(evidence),clients,tools,sources,trace: pullsTrace,reports,verdict}),{flag: "wx"});
	if(verdict.status==="blocked")process.exitCode=2;
}
finally
{await rm(root,{recursive: true,force: true});}
