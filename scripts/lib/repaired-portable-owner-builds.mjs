/** @file Actual compiler captures for the original no-Lake-lock portable owned-field authors. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile,mkdir,symlink,mkdtemp,rm,copyFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {workshopPackageProduct as product} from "./workshop-package-repair.mjs";
import {fieldRoutes,portableOwnedFieldSites} from "./candidate-portable-owned-fields.mjs";
import {prepareRustCorpusDependencies} from "../../tests/helpers/type-corpus-rust.mjs";
const hash=v=>sha256(canonicalJson(v));
export const portableOwnerBuildPins={
	"ordinary-full": {
		"tree": "9bb31442ca6c893919f715b1169fe9841b77897596848476c84c4a1113e77aa1"
		, "config": "0b4982b6a215c5ec8f3502330ca36a815f18e3157a1e9d16ed8e3eab31fa3311"
		, "review": "8f6bb1d448ee28e42376f72d162acb25cb7e0f7e37e3a16ea1a50eaa73b8cae2"
		, "model": "0768008cac55662e2f62512d45787f7d321b324c636cd0cec74ca312fcc69555"
		, "binding": "7e11c970f24a5e3b3c042b50b1349bbde71f66b700b95f8ba1bbe5d3a20987dc"
		, "component": "4c638793e660eecc6beb08d1ee8d795e4769cf8cc316b5a929b3d05a7d450a8f"
		, "receipt": "3cb8783823302abf886ade76a144d6bb8b0a4f6bd02b31c9ea82e0718b55c2d3"
		, "archives": {
			"cargo": {
				"bytes": 53915324
				, "path": "archives/owned-checked-records-1.0.0.crate"
				, "sha256": "33d8555313206ebd3009412301f9bf61be63cda0e7209721dd5402283aa9629e"
			}
			, "pypi": {
				"bytes": 53953122
				, "path": "archives/lean_owned_checked_records-1.0.0-py3-none-manylinux_2_38_x86_64.whl"
				, "sha256": "1be8d327c463621fdb631836df5aa9c75ed3a14a4a43f52ecb1154fe52358966"
			}
			, "rubygems": {
				"bytes": 52706304
				, "path": "archives/lean_bridge_owned_checked_records-1.0.0-x86_64-linux.gem"
				, "sha256": "e89fdd89e566bff5844eccf5c875acfaa55bece70791365182eeef23deb7e091"
			}
		}
		, "dependencies": "48229987e373402555e4398ebc03073472b74d3f74e13f97c928af53e59be8dd"
	}
	, "ordinary-result-only": {
		"tree": "a719088ae3a2ec405ef24929d5c4d6d8033e4a6815a4d2987285173630b4a106"
		, "config": "78cdaa2a1d7e93f7f0acd0ca62e22e12c7eb2d57488ba0646a4d194ead4a4e2a"
		, "review": "2b788dc047c67a7d13bbefffe9d507356bc83263544d832f59a88c66bad5f832"
		, "model": "ddba5203433a93348897d3b5b562a91df854020137ce6e9b0e1405720b8960f2"
		, "binding": "a9910d06f1514a61aa080f7fbeadec38cc7cd6cd885693dd1259462dbd32a9f2"
		, "component": "fe0b2d64eff96bb737c87dbcca191c95a3c5dd3251bb5097c1008440aeb2553c"
		, "receipt": "e498bb61b43c8ecc1fbfd14fcb527d1176c6f66b93cf7144be6e31729a797547"
		, "archives": {
			"cargo": {
				"bytes": 53834473
				, "path": "archives/owned-checked-records-result-only-1.0.0.crate"
				, "sha256": "3a3e713a4cb04a0991b2f2a5b38b884d4c2880a5e6357896674574cc245dfa40"
			}
			, "pypi": {
				"bytes": 53873695
				, "path": "archives/lean_owned_checked_records_result_only-1.0.0-py3-none-manylinux_2_38_x86_64.whl"
				, "sha256": "f60d1cbe0fc6a6ce72e83dd3a514c22b13b87f3c5084810e2db31fe7f9309f54"
			}
			, "rubygems": {
				"bytes": 52610560
				, "path": "archives/lean_bridge_owned_checked_records-result-only-1.0.0-x86_64-linux.gem"
				, "sha256": "22512df9518e3782df5603e110628807ff7ae772b667fa1da4e7d0e0e36f7ddc"
			}
		}
		, "dependencies": "48229987e373402555e4398ebc03073472b74d3f74e13f97c928af53e59be8dd"
	}
	, "reviewed-full": {
		"tree": "53d7c87fa99c31e34134bd13e1f7960b56008043536c16ae5f9ac109b5cd4af6"
		, "config": "5629ea0c6ce1e22d73e2366eb267ad17ad6d47a2ab05643c584b391b56abcb94"
		, "review": "8f6bb1d448ee28e42376f72d162acb25cb7e0f7e37e3a16ea1a50eaa73b8cae2"
		, "model": "e39c9e7cdb41bf58aa0c3274ea43912b42e521a446e83ab98d6916b89d787384"
		, "binding": "494fb4082184a36f1a9cbf85daa824ed103ad40a6e60b8abf11bd45accd8dbcc"
		, "component": "ff6bb76fe9b62def5b3528651f16c38941584ada6f8e12b9dc27cb920bd9cda0"
		, "receipt": "cdde23eb9907e857f75d7833d888198b59f32ad34d07341708d56ebad3ca9234"
		, "archives": {
			"cargo": {
				"bytes": 53918471
				, "path": "archives/owned-checked-records-1.0.0.crate"
				, "sha256": "82c7b4949a589b497b26d35b087651812301e321b7a9b4432a8eafce2978883b"
			}
			, "pypi": {
				"bytes": 53956889
				, "path": "archives/lean_owned_checked_records-1.0.0-py3-none-manylinux_2_38_x86_64.whl"
				, "sha256": "afd3f86a96363dff67df24801015ec503cda3db461d33fdeea6fd5c0eb0768ad"
			}
			, "rubygems": {
				"bytes": 52712448
				, "path": "archives/lean_bridge_owned_checked_records-1.0.0-x86_64-linux.gem"
				, "sha256": "4c739fb5941303e418272c75d5c631b99793d995f541f47d383d5e4808923fa8"
			}
		}
		, "dependencies": "48229987e373402555e4398ebc03073472b74d3f74e13f97c928af53e59be8dd"
	}
	, "reviewed-result-only": {
		"tree": "41acc69661adcb10f76e4442b2f7f548290f8017ba5e3c1d70745683d73cde1d"
		, "config": "ec410a1292ca3110f4446f04bd00fe71cd045258b76188a2aa6dddba97551242"
		, "review": "2b788dc047c67a7d13bbefffe9d507356bc83263544d832f59a88c66bad5f832"
		, "model": "37e90762f5370eb848b613e610273ee9b2aeea5ab0f05f575317c191f351d56a"
		, "binding": "2d0c8c885ee710e33254874c68028a621230636aadbdad02be100183dcac43d4"
		, "component": "f1163b28bbc1b01954b4f9ce8b285fc991d6a66393d5577a23985067a4ec7fbe"
		, "receipt": "428f870f9fbb72e99920cb8dc0a0c892c837aed5b3e5cf3663390fa8f00e7c2f"
		, "archives": {
			"cargo": {
				"bytes": 53835885
				, "path": "archives/owned-checked-records-result-only-1.0.0.crate"
				, "sha256": "031ee534c6d0818842c844bbeb6fb2c0f52c124ac9f0ba615d83e3d85106a393"
			}
			, "pypi": {
				"bytes": 53876874
				, "path": "archives/lean_owned_checked_records_result_only-1.0.0-py3-none-manylinux_2_38_x86_64.whl"
				, "sha256": "d960fe1493efeaa619ee2c5a39bccece44f05620484d503bac8623bdeaa2d01d"
			}
			, "rubygems": {
				"bytes": 52612096
				, "path": "archives/lean_bridge_owned_checked_records-result-only-1.0.0-x86_64-linux.gem"
				, "sha256": "721c03c4e3c2f0767bbfcef4c47224500140ba113460cca26aa0f5b278f4b2db"
			}
		}
		, "dependencies": "48229987e373402555e4398ebc03073472b74d3f74e13f97c928af53e59be8dd"
	}
};
/**
 * A deliberate single-import instrumentation, never a modified public consumer program.
 *
 * @param source - Original source or archive input.
 * @param wrapper - Instrumentation used to observe the original build.
 */
export function portableOwnerInstrument(source,wrapper)
{
	const old='import { buildCanonicalProject } from "../src/build/canonical-build.mjs";';
	assert.equal(source.split(old).length,2);return source.replace(old,"import { buildCanonicalProject } from "+JSON.stringify(wrapper)+";");
}
/**
 * Preserve the original no-lock invocation while explicitly disabling every compiler cache.
 *
 * @param options - Build or replay settings for the selected host.
 */
export function portableOwnerBuildOptions(options)
{
	assert.equal(options.lakeSnapshot,undefined,"preserve the original lock-absent compiler invocation");assert.deepEqual(options.targets,["pypi","rubygems","cargo"]);
	return {...options,cache: {policy: "off",directory: null}};
}
/**
 * Capture only real compiler outputs; this fixture has no lock and the original compiler has no Lake dependency record.
 *
 * @param c - Capture from one isolated compiler run.
 * @param d - Decoded manifest, configuration and package evidence.
 * @param roots - Previously seen build roots used to check isolation.
 */
export function checkPortableOwnerCapture(c,d,roots)
{
	const pin=portableOwnerBuildPins[c.route];assert.ok(pin&&["first","second"].includes(c.pass));
	const {manifest: m,model,component,receipt,configuration,dependencies}=d,si=model.sourceIdentity;
	assert.equal(hash(dependencies),c.route.endsWith("-full")?"73e5d31a1d4c84bb44a1ee53cdb566871dea8f68d20caae930aeb8a31cb2e890":"a35ff41031107907365a8bc49a05fccddee2864091df5f45b74b73059be5a5de");
	assert.equal(dependencies.sha256,pin.dependencies);
	assert.deepEqual([hash(model),hash(component),hash(receipt),hash(configuration)],[pin.model,pin.component,pin.receipt,pin.config]);
	assert.deepEqual([model.profile,model.pointerBits,model.byteOrder,m.profile],["native-library-v1",64,"little","native-library-v1"]);
	assert.deepEqual([si.sourceTreeSha256,si.exportConfigurationSha256,si.exportConfigurationSource],[pin.tree,pin.config,canonicalJson(configuration)]);
	assert.equal(si.lakeDependencies,undefined,"do not invent a dependency workspace for the original lock-absent build");
	assert.equal(si.reviewedBindingIr?.sourceSha256??null,c.route.startsWith("reviewed-")?pin.review:null);
	assert.deepEqual([component.modelSha256,component.bindingIrSha256,component.runtimeIdentity,m.bindingIrSha256,m.configurationSha256],[pin.model,pin.binding,m.nativeRuntimeIdentity,pin.binding,pin.config]);
	assert.equal(model.bindingIrSha256,pin.binding);portableOwnedFieldSites(model.bindingIr,c.route.endsWith("-full"));
	assert.deepEqual([m.component,receipt.component,receipt.source,receipt.profiles],[model.component,model.component,{treeSha256: pin.tree},[{id: "native-library-v1",bindingIrSha256: pin.binding,runtimeIdentity: m.nativeRuntimeIdentity}]]);
	assert.deepEqual(m.projections.map(p=>p.ecosystem).sort(),["cargo","pypi","rubygems"]);
	assert.deepEqual(m.projections.flatMap(p=>p.packages),m.packages);assert.equal(m.packages.length,3);assert.equal(receipt.packages.length,3);
	const archives={};for(const p of receipt.packages)
	{assert.equal(p.role,"component");assert.equal(p.runtimeDelivery,"embedded");assert.deepEqual(p.requires,[]);assert.equal(p.runtimeIdentity,m.nativeRuntimeIdentity);assert.equal(p.artifacts.length,1);const a=p.artifacts[0];archives[p.target]=a;
		const found=m.packages.filter(x=>"archives/"+x.archive===a.path);assert.equal(found.length,1);assert.equal(found[0].sha256,a.sha256);assert.equal(found[0].compilerAccess,false);
	}assert.deepEqual(archives,pin.archives);
	assert.deepEqual(c,{product,route: c.route,pass: c.pass,project: c.project,output: c.output,cache: {policy: "off",directory: null},targets: ["pypi","rubygems","cargo"],lakeMode: "original-lock-absent",tree: pin.tree,config: pin.config,review: c.route.startsWith("reviewed-")?pin.review:null,model: pin.model,component: pin.component,manifest: hash(m),receipt: pin.receipt,archives});
	for(const root of [c.project,c.output])
	{assert.match(root,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(root),"reused portable owner compiler root");roots.add(root);}
}
/**
 * The original test calls this after the actual immutable compiler returns, before removing its source or output.
 *
 * @param options - Build or replay settings for the selected host.
 * @param built - Output from the completed package build.
 * @param pass - First or second isolated build.
 * @param records - Build records for the independent runs.
 */
export async function capturePortableOwnerBuild(options,built,pass,records)
{
	const project=await realpath(options.projectRoot),output=await realpath(options.outputRoot);assert.deepEqual(options.cache,{policy: "off",directory: null});assert.deepEqual(options.targets,["pypi","rubygems","cargo"]);assert.equal(options.lakeSnapshot,undefined);
	await assert.rejects(readFile(join(project,"lake-manifest.json")),{code: "ENOENT"});
	const read=async p=>{const raw=await readFile(p),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
	const manifest=await read(join(output,"native-release.json"));assert.deepEqual(built,{schemaVersion: 1,project,output,targets: options.targets,...manifest});
	const model=await read(join(output,"native/component/model.json")),component=await read(join(output,"native/component/native-component.json")),configuration=await read(join(project,"lean-bridge.exports.json"));
	const route=fieldRoutes.find(r=>portableOwnerBuildPins[r].tree===model.sourceIdentity.sourceTreeSha256);assert.ok(route);
	const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
	if(route.startsWith("reviewed-"))assert.equal(sha256(await readFile(join(project,"api.binding-ir.json"))),portableOwnerBuildPins[route].review);
	const root=join(records,route);await mkdir(root);const vendorWork=await mkdtemp(join(tmpdir(),"lb-owned-vendor-"));let dependencies;
	try
	{
		const handoff=join(vendorWork,"handoff");dependencies=await prepareRustCorpusDependencies({rustRoot: join(output,"native/rust"),directory: vendorWork,handoff,environment: options.environment});
		const shared=join(records,"../../vendor");await mkdir(shared,{recursive: true});const file=join(shared,dependencies.archive),raw=await readFile(join(handoff,dependencies.archive));
		try
		{assert.deepEqual(await readFile(file),raw);}catch(e)
		{if(e.code!=="ENOENT")throw e;await copyFile(join(handoff,dependencies.archive),file);}
	}finally
	{await rm(vendorWork,{recursive: true});}
	const data={manifest,model,component,receipt,configuration,dependencies},pin=portableOwnerBuildPins[route];
	const capture={product,route,pass,project: sha256(project),output: sha256(output),cache: options.cache,targets: options.targets,lakeMode: "original-lock-absent",tree: pin.tree,config: hash(configuration),review: route.startsWith("reviewed-")?pin.review:null,model: hash(model),component: hash(component),manifest: hash(manifest),receipt: hash(receipt),archives: Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts[0]]))};
	checkPortableOwnerCapture(capture,data,new Set());await writeFile(join(root,"data.json"),canonicalJson(data),{flag: "wx"});await writeFile(join(root,"capture.json"),canonicalJson(capture),{flag: "wx"});
}
/**
 * Keep the original test and all helpers; replace just the compiler import with a recording delegate.
 *
 * @param cwd - Working directory of the source checkout.
 * @param entry - Package entry to inspect.
 * @param source - Original source or archive input.
 * @param stage - Directory used to stage the test project.
 * @param pass - First or second isolated build.
 */
export async function stagePortableOwnerTest(cwd,entry,source,stage,pass)
{
	assert.equal(entry,"tests/owned-checked-record-language-packaging.test.mjs");
	const testRoot=join(stage,"instrumented"),tests=join(testRoot,"tests"),records=join(stage,"captures");await mkdir(tests,{recursive: true});await mkdir(records);
	await symlink(join(cwd,"src"),join(testRoot,"src"),"dir");await symlink(join(cwd,"tests/helpers"),join(tests,"helpers"),"dir");
	const wrapper=join(tests,"compiler-capture.mjs"),compiler=pathToFileURL(join(cwd,"src/build/canonical-build.mjs")).href;
	const body='import {buildCanonicalProject as build} from '+JSON.stringify(compiler)+';\nimport {capturePortableOwnerBuild as capture,portableOwnerBuildOptions as optionsFor} from '+JSON.stringify(import.meta.url)+';\nexport async function buildCanonicalProject(options){const actual=optionsFor(options),result=await build(actual);await capture(actual,result,'+JSON.stringify(pass)+','+JSON.stringify(records)+');return result;}\n';
	await writeFile(wrapper,body,{flag: "wx"});const code=portableOwnerInstrument(source.toString(),pathToFileURL(wrapper).href),test=join(tests,"installed.test.mjs");await writeFile(test,code,{flag: "wx"});
	return {test,records,source: sha256(source),instrumented: sha256(code),wrapper: sha256(body)};
}
