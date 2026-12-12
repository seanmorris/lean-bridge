/** @file Install the real wasm32 component by name and replay its embedded PHP callers after relocation. */
import assert from "node:assert/strict";
import {execFile,execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,mkdtemp,readFile,rename,rm,statfs,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {copiedEngineIntegrity,installVerifiedNpmByName} from "./candidate-zend-npm-install.mjs";

const integrity=b=>"sha512-"+createHash("sha512").update(b).digest("base64"),run=promisify(execFile);
const runtime="@lean-bridge/php-wasm-copied-runtime";
const names={callables: "callables",compounds: "compounds","structured-callables": "structured",collections: "collections",aliases: "aliases",variants: "variants"};

/**
 * Inspect the upstream interpreter only after its original npm digest matches.
 * Keep just file digests, not a second expanded copy, across installations.
 *
 * @param path - Original upstream php-wasm@0.1.0 tarball.
 */
export async function corpusPhpEngine(path)
{
	const bytes=await readFile(path);assert.equal(integrity(bytes),copiedEngineIntegrity);
	const scratch=await mkdtemp(join(tmpdir(),"lb-php-engine-"));
	try
	{
		execFileSync("tar",["--extract","--gzip","--no-same-owner","--file","-","--directory",scratch],{input: bytes});
		const root=join(scratch,"package"),manifest=JSON.parse(await readFile(join(root,"package.json"))),files=new Map();
		assert.deepEqual([manifest.name,manifest.version,manifest.dependencies??{},manifest.peerDependencies??{},manifest.optionalDependencies??{}],["php-wasm","0.1.0",{},{},{}]);
		for(const f of await nativeArtifactPaths(root))files.set(f,sha256(await readFile(join(root,f))));
		return {name: manifest.name,version: manifest.version,bytes,manifest,files,sha256: sha256(bytes),integrity: copiedEngineIntegrity};
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}

/**
 * Reconstruct the two release coordinates from receipt-named archive bytes.
 *
 * @param slug - The selected suite, without php-wasm-.
 * @param entries - Component and runtime with archive bytes in that order.
 */
export function corpusPhpPackages(slug,entries)
{
	assert.ok(Object.hasOwn(names,slug));assert.equal(entries.length,2);
	const pkgs=entries.map(({name,version,bytes,sha256: hash})=>{
		assert.equal(sha256(bytes),hash);
		const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const m=JSON.parse(files.get("package.json"));assert.deepEqual([m.name,m.version],[name,version]);
		for(const k of ["scripts","bin","optionalDependencies","bundleDependencies","bundledDependencies","peerDependenciesMeta","overrides","workspaces"])assert.equal(m[k],undefined,k);
		return {name,version,bytes,manifest: m,files,sha256: hash,integrity: integrity(bytes)};
	});
	const [app,rt]=pkgs;assert.deepEqual([app.name,app.version,rt.name],["lean-bridge-"+names[slug]+"-wasm","1.0.0",runtime]);
	assert.match(rt.version,/^0\.0\.0-copied1\.[0-9a-f]{64}$/u);
	assert.deepEqual([app.manifest.dependencies,app.manifest.peerDependencies,rt.manifest.dependencies??{},rt.manifest.peerDependencies??{}],[{[runtime]: rt.version},{"php-wasm": "0.1.0"},{},{}]);
	return pkgs;
}

/**
 * Shut down the private release feed before npm installs. Move the installed directory
 * and run the original public caller with no compiler, feed or package manager on PATH.
 *
 * @param slug - One of the six PHP-Wasm suites.
 * @param dir - Authenticated build route directory.
 * @param row - Original report for this route.
 * @param engine - Integrity-checked upstream npm interpreter.
 * @param git - Read a pinned candidate Git blob by path.
 * @param helper - Import the selected candidate fixture helper.
 */
export async function runCorpusPhpInstall(slug,dir,row,engine,git,helper)
{
	const entries=[];
	for(const role of ["component","runtime"])
	{
		const [pkg]=row.packages.filter(p=>p.role===role);assert.equal(pkg.ecosystem,"npm");assert.equal(pkg.artifacts.length,1);
		const [a]=pkg.artifacts;assert.match(a.path,/^packages\/php-wasm\/archives\/[\w@.+-]+\.tgz$/u);
		const bytes=await readFile(join(dir,"handoff",a.path));assert.equal(bytes.length,a.bytes);
		entries.push({name: pkg.name,version: pkg.version,bytes,sha256: a.sha256});
	}
	const pkgs=corpusPhpPackages(slug,entries),app=pkgs[0].name,route=row.path;
	const alias={aliases: "Alias",variants: "Variant",collections: "Collection",compounds: "Compound"}[slug],e=row.phpWasm??row;
	const files={};assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	if(alias)
	{
		const f=await helper("php-wasm-"+alias.toLowerCase()+"-fixture");
		files["request-embedded.json"]=f["phpWasm"+alias+"Request"]("embedded");assert.equal(sha256(files["request-embedded.json"]),e.requests.embedded);
		for(const mode of ["weak","strict"])files[mode+".php"]=f["phpWasm"+alias+"Consumer"](mode,route);
		for(const [file,name] of [["driver","php-wasm"],["node","php-wasm-node"]])files[file+".mjs"]=git("tests/fixtures/type-corpus/consumers/"+name+".mjs");
		for(const [f,b] of Object.entries(files))assert.equal(sha256(b),e.deployment[f].sha256,f);
		for(const [f,h] of Object.entries(e.host.files))assert.equal(engine.files.get(f),h.sha256,f);
		assert.equal(engine.files.size,Object.keys(e.host.files).length);
	}
	else
	{
		const caller=join(dir,"caller");
		for(const f of ["strict.php","weak.php","driver.mjs","node.mjs"])files[f]=await readFile(join(caller,f));
		const source=(slug==="callables"?git("tests/fixtures/callable-consumers/php-wasm.php").toString().replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(route==="reviewed-ir"?"value":"arg")+"';"):await (await helper("php-wasm-structured-callable-fixture")).phpWasmStructuredCallableConsumer(route)).replace("require 'vendor/autoload.php';","");
		assert.equal(sha256(source),row.consumerSha256);
		for(const mode of ["weak","strict"])assert.equal(files[mode+".php"].toString(),source.replace("declare(strict_types=0);","declare(strict_types="+Number(mode==="strict")+");"));
		const spec=git("tests/helpers/copied-fixture-php-wasm.mjs").toString().split('await saveLakeFile(root, "node.mjs", `');assert.equal(spec.length,2);
		assert.equal(files["node.mjs"].toString(),spec[1].split('`);')[0].replace('${JSON.stringify(name)}',JSON.stringify(app)));
		const tools=JSON.parse(await readFile(join(caller,"tools.json")));
		for(const [f,h] of Object.entries(tools.host))assert.equal(engine.files.get(f),h);
	}
	assert.equal(sha256(files["driver.mjs"]),e.driverSha256);
	const space=await statfs(tmpdir());assert.ok(space.bavail*space.bsize>=2*1024**3,"Need 2 GiB before installing PHP-Wasm");
	const scratch=await mkdtemp(join(tmpdir(),"lb-php-installed-"));
	try
	{
		const fresh=join(scratch,"project"),moved=join(scratch,"moved");await mkdir(fresh);
		const graph=await installVerifiedNpmByName(fresh,[...pkgs,engine],{[app]: "1.0.0"});await rename(fresh,moved);
		for(const [f,b] of Object.entries(files))await writeFile(join(moved,f),b,{flag: "wx"});
		const runs=[];
		for(const loading of ["startup","lazy"])for(const mode of ["weak","strict"])
		{
			const {stdout,stderr}=await run(process.execPath,["node.mjs","embedded",loading,mode,app],{cwd: moved,env: {PATH: "/no-build-tools",HOME: scratch},timeout: 120000,maxBuffer: 4<<20});
			assert.equal(stderr,"");const actual=JSON.parse(stdout);
			const matches=e.executions.filter(x=>x.realm==="node"&&x.arrangement==="embedded"&&x.loading===loading&&x.mode===mode);assert.equal(matches.length,1);
			assert.deepEqual({realm: "node",arrangement: "embedded",loading,mode,...actual},matches[0]);
			runs.push({loading,mode,observed: sha256(canonicalJson(actual))});
		}
		return {graph,runs,callers: Object.fromEntries(Object.entries(files).map(([k,b])=>[k,sha256(b)]))};
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}
