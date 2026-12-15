/** @file Match the repaired primary and peer Lean sources to every original PHP-Wasm release before running any compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {mkdtemp,mkdir,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {sha256,canonicalJson} from "../src/capsule/node.mjs";
import {ownedPhpWasmAllPositions} from "./lib/candidate-owned-php-wasm-positions.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendOwnerOrigin as origin,summarizeZendOwners,zendOwnerBuildControl} from "./lib/repaired-zend-owner-builds.mjs";
const [checkout,archive,flag,output,...extra]=process.argv.slice(2);assert.ok(archive&&!extra.length&&(!flag&&!output||flag==="--save-control"&&output&&archive!=="--control"),"Expected repaired checkout, original upload or --control, optionally --save-control NEW_FILE");
const kit=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd: kit}),load=f=>import(pathToFileURL(join(kit,f)));
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const read=f=>readFile(new URL("../docs/evidence/candidate-226b7fe8/"+f,import.meta.url));
const zip=archive==="--control"?null:await realpath(archive);let control;
if(zip)
{
	const b=await readFile(zip);assert.deepEqual([b.length,sha256(b)],[origin.bytes,origin.archive]);
	const full=execFileSync("unzip",["-p",zip,"owned-checked-record-php-wasm/packages.json"],{maxBuffer: 24<<20});
	assert.equal(sha256(full),origin.report);control={origin,rows: summarizeZendOwners(JSON.parse(full),false)};
}else
{
	control=await zendOwnerBuildControl();
}
const raw=await Promise.all(["owned-php-wasm","owned-php-wasm-shapes","owned-php-wasm-proof"].map(n=>read(n+".json")));
const ids=ownedPhpWasmAllPositions(...raw,origin);assert.equal(new Set(ids).size,24);const [,shapes,proof]=raw.map(v=>JSON.parse(v));
const frozen=async f=>{const original=git("show","HEAD:"+f);assert.deepEqual(await readFile(join(kit,f)),original);return original;};
for(const [mode,h] of Object.entries(shapes.callers))
{
	const suffix={contexts: "php-wasm-contexts",full: "php-wasm","result-only": "result-only-php-wasm"}[mode];
	assert.equal(sha256(await frozen("tests/fixtures/structured-types/owned-checked-record-"+suffix+".php")),h);
}
for(const [f,h] of Object.entries({"tests/helpers/owned-php-wasm-packages.mjs": "0f0b3c35e6e32dd44063f1527fc981d66479623824d663e7b9870c5ab402e6e9"
	, "tests/helpers/owned-checked-record-php-wasm-peer.mjs": "037050eb50c62a1b9d8941a8a9976d3731345ea7c8eba30bbc61115fe745f0a6"
	, "tests/helpers/owned-php-wasm-cli.mjs": "6d840c38121cad3336b04e4fbe7c4852101f182ab45a43fa9ac87b56e7bdb8c2"
	, "tests/owned-checked-record-php-wasm-packaging.test.mjs": "5d97a3d9ee8f1d50d3e4edfc2a07188bbd24b132878f2afa1def654fd9b48fa6"}))assert.equal(sha256(await frozen(f)),h,f);
const {ownedCheckedRecordMixedSelection}=await load("tests/helpers/owned-checked-record-mixed-fixture.mjs");
const {ownedCheckedRecordPhpWasmPeerSelection}=await load("tests/helpers/owned-checked-record-php-wasm-peer.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const base="tests/fixtures/onboarding/owned-checked-records",root=await mkdtemp(join(tmpdir(),"lb-zend-owner-authors-")),trees={primary: new Set(),peer: new Set()};
try
{
	for(const row of proof.rows)
	{
		const route=row.route,reviewed=route.startsWith("reviewed-"),author=reviewed?"reviewed":"ordinary",mode=route.slice(author.length+1),resultOnly=mode==="result-only";
		const shape=shapes.rows.find(s=>s.route===route),prefix="owned-checked-record-php-wasm/evidence/"+mode+"/"+author+"/";
		for(const peer of [false,true])
		{
			const kind=peer?"peer":"primary",dir=join(root,route+"-"+kind);await mkdir(dir);
			const id=peer?shape.peerReceipt:row.receipt,raw=Buffer.from(canonicalJson(control.rows[route][kind].receipt));assert.equal(sha256(raw),id);
			if(zip)assert.deepEqual(execFileSync("unzip",["-p",zip,prefix+(peer?"checked-peer-handoff":"handoff")+"/package-set-receipt.json"]),raw);
			const r=JSON.parse(raw),sel=peer?ownedCheckedRecordPhpWasmPeerSelection(reviewed):ownedCheckedRecordMixedSelection(route);
			let cfg=sel.configuration;if(!peer)
			{
				cfg=reviewed?{schemaVersion: 1,modules: cfg.modules}:{...cfg};const end="owned-php-wasm-checked-record"+(resultOnly?"-result-only":"");
				cfg.targets={"php-wasm": {npm: {name: "@lean-bridge-test/"+end,version: "1.0.0"},composer: {name: "lean-bridge-test/"+end,version: "1.0.0"},...resultOnly?{hostCallbacks: false}:{}}};
			}
			const put=(f,data)=>writeFile(join(dir,f),data,{flag: "wx"});for(const f of ["OwnedCheckedRecords.lean","lean-toolchain","lakefile.toml"])
			{
				const source=await frozen(base+"/"+f);if(f==="OwnedCheckedRecords.lean")assert.equal(sha256(source),row.source);
				await put(f,peer&&f==="lakefile.toml"?source.toString().replace('name = "owned-checked-records"','name = "owned-checked-records-peer"'):source);
			}
			await put("lean-bridge.exports.json",canonicalJson(cfg));if(reviewed)await put("reviewed.binding-ir.json",canonicalJson(sel.reviewedIr));
			const tree=(await inspectLeanProject(dir)).sourceTreeSha256;assert.equal(tree,r.source.treeSha256);if(!peer)assert.equal(tree,row.tree);
			trees[kind].add(tree);console.log(route,kind,tree);
		}
	}
	assert.deepEqual([trees.primary.size,trees.peer.size],[4,2]);console.log("Matched all four primary and both peer author trees. No installed case is credited by this preflight.");
	if(output)await writeFile(output,canonicalJson(control),{flag: "wx"});
}finally
{await rm(root,{recursive: true});}
