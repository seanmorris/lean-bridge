/** @file Reopen the exact Dials gem and independently regenerate its synchronous Ruby adapter. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reconcileHostExports} from "../../src/analyze/host-export-model.mjs";
import {generateCTaskExports} from "../../src/backends/c/task-exports.mjs";
import {generateSyncWire} from "../../src/backends/c/sync-wire.mjs";
import {generateRubySyncSources} from "../../src/backends/ruby/sync-io.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {checkNominalPrimitiveSubtypeRubyArchive as openGem} from "../../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs";
import {dialsSites,rubyCursorBoundary} from "./candidate-dials.mjs";
const hash=v=>sha256(canonicalJson(v)),inner="lean-bridge/package-receipt.json";
/**
 * Require the closed original payload, three ELF providers and byte-identical generated public adapters.
 *
 * @param handoff - Exact package-set handoff directory.
 * @param data - Authenticated configuration, package receipt, IR and elaboration.
 */
export async function openStockRubyDials(handoff,data)
{
	const {configuration,receipt,ir,elaboration: ev}=data;assert.equal(receipt.packages.length,1);const [p]=receipt.packages;
	assert.deepEqual([p.name,p.version,p.target,p.ecosystem,p.profile,p.role,p.runtimeDelivery,p.requires,p.artifacts.length],["dials","1.0.0","rubygems","rubygems","native-ruby-io-v1","component","embedded",[],1]);
	const [a]=p.artifacts;assert.equal(a.path,"archives/dials-1.0.0-x86_64-linux.gem");const archive=join(handoff,a.path),bytes=await readFile(archive);assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);
	assert.deepEqual([receipt.component,receipt.source,receipt.profiles],[ir.component,{treeSha256: ev.sourceTreeSha256},[{id: p.profile,bindingIrSha256: hashBindingIr(ir),runtimeIdentity: p.runtimeIdentity}]]);
	assert.equal(hash(configuration),ev.configurationSha256);dialsSites(ir,"rubygems");assert.deepEqual([ev.selection.synchronousIO,ev.selection.taskExports,ev.selection.asyncIterators,ev.selection.leanResources],[true,[],[],[]]);
	const receiptBytes=execFileSync("bash",["-o","pipefail","-c",'tar -xOf "$1" data.tar.gz | tar -xzOf - "$2"',"gem",archive,inner],{maxBuffer: 2<<20}),m=JSON.parse(receiptBytes);assert.equal(receiptBytes.toString(),canonicalJson(m));
	assert.deepEqual([m.schemaVersion,m.kind,m.profile,m.component,m.name,m.version,m.requirePath,m.namespace,m.platform,m.ruby,m.glibcMinimumVersion,m.sourceTreeSha256,m.bindingIrSha256,m.runtimeIdentity],[1,"lean-bridge-native-ruby-io",p.profile,ir.component,p.name,p.version,"lean_bridge/dials","LeanBridge::Dials","x86_64-linux","3.3","2.38",ev.sourceTreeSha256,hashBindingIr(ir),p.runtimeIdentity]);
	const files={...m.files,[inner]: {bytes: receiptBytes.length,sha256: sha256(receiptBytes)}},members=openGem({archive: bytes,artifact: a,receiptBytes,files});
	assert.deepEqual(members.get("lean-bridge/binding-ir.json"),Buffer.from(canonicalJson(ir)));assert.deepEqual(members.get("lean-bridge/elaboration.json"),Buffer.from(canonicalJson(ev)));
	const runtimeBytes=members.get("lean-bridge/runtime.json"),runtime=JSON.parse(runtimeBytes);assert.equal(runtimeBytes.toString(),canonicalJson(runtime));assert.equal(sha256(runtimeBytes),p.runtimeIdentity);assert.deepEqual([runtime.profile,runtime.pointerBits],["native-library-v1",64]);
	const libraries={};for(const [name,meta] of Object.entries(files))if(name.endsWith(".so"))
	{
		assert.ok(name.startsWith("lib/lean_bridge/dials/native/linux-x64/"));validateNativeElf(members.get(name));libraries[name]=meta;
	}
	assert.deepEqual(Object.keys(libraries).sort(),["liblbc_dials.so","liblean_bridge_native.so","libleanshared.so"].map(n=>"lib/lean_bridge/dials/native/linux-x64/"+n).sort());
	for(const n of ["liblean_bridge_native.so","libleanshared.so"])assert.deepEqual(libraries["lib/lean_bridge/dials/native/linux-x64/"+n],runtime.files["lib/"+n]);
	assert.equal(ev.hostImportsSourceSha256,null);const reconstructed=reconcileHostExports({ir: null,owned: [],component: ir.component,metadata: ev.metadata,selection: ev.selection,review: ev.reviewedSourceSha256?{source: canonicalJson(ir)}:null});assert.deepEqual(reconstructed.api,ir);
	const skeleton=generateCTaskExports({name: "dials",modules: configuration.modules,entries: reconstructed.entries,resources: [],synchronousIO: true,integerMode: "words",componentIdentity: "0".repeat(64)}),wire=generateSyncWire(skeleton.prefix,reconstructed.entries,{tasks: false,resources: []});
	const source=await generateRubySyncSources({name: "dials",wire,evidence: {componentId: ir.component.id,library: "liblbc_dials.so",libraries: Object.fromEntries(Object.entries(libraries).map(([n,h])=>[n.split("/").at(-1),h.sha256])),runtimeIdentity: p.runtimeIdentity}});
	assert.deepEqual(Object.keys(source.files).sort(),Object.keys(files).filter(n=>n.endsWith(".rb")).sort());for(const [n,b] of Object.entries(source.files))assert.deepEqual(members.get(n),Buffer.from(b),n);
	assert.ok(members.has("lib/lean_bridge/dials/sync_iterator.rb")&&!members.has("lib/lean_bridge/dials/task_runtime.rb"));
	return {facts: {package: p,inner: sha256(receiptBytes),binding: hashBindingIr(ir),ir: hash(ir),elaboration: hash(ev),api: files["lib/lean_bridge/dials.rb"].sha256,iterator: files["lib/lean_bridge/dials/sync_iterator.rb"].sha256,libraries,runtime: hash(runtime)},files};
}
/**
 * Verify normal public-name resolution, every original program and the exact loaded libraries in both placements.
 *
 * @param stock - Actual isolated stock Ruby execution.
 * @param opened - Independently reopened original package inventory.
 * @param sources - Independently pinned original caller hashes.
 */
export function checkStockRubyDials(stock,opened,sources)
{
	assert.equal(stock.image,"sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6");assert.match(stock.version,/^ruby 3\.3\.12 /u);for(const h of [stock.ruby,stock.gem])assert.match(h,/^[a-f0-9]{64}$/u);const f=opened.facts,a=f.package.artifacts[0];assert.equal(stock.archive,a.sha256);
	const resolution=stock.resolution;assert.match(resolution.toolVersion,/^\d+\.\d+\.\d+$/u);assert.deepEqual(resolution,{requested: ["dials=1.0.0"],selected: "dials",version: "1.0.0",file: "dials-1.0.0-x86_64-linux.gem",archive: a.sha256,manager: "gem",toolVersion: resolution.toolVersion,stdout: "Successfully installed dials-1.0.0-x86_64-linux\n1 gem installed\n",specs: ["dials-1.0.0-x86_64-linux.gemspec"]});
	assert.deepEqual(Object.keys(stock).sort(),["archive","gem","image","observations","resolution","ruby","version"]);assert.deepEqual(Object.keys(stock.observations).sort(),["installed","relocated"]);assert.deepEqual(stock.observations.installed,stock.observations.relocated);
	for(const o of Object.values(stock.observations))
	{
		assert.match(o.specification,/^[a-f0-9]{64}$/u);const programs={};
		for(const [name,key,stdout] of [["consumer.rb","tests/fixtures/native-immediate-cursor/consumer.rb",""],["observations.rb","verifier:observations.rb",JSON.stringify(rubyCursorBoundary)+"\n"]])programs[name]={caller: sources[key],stdout,state: "closed",libraries: f.libraries};
		assert.deepEqual(o,{specification: o.specification,api: f.api,iterator: f.iterator,receipt: f.inner,programs});
	}
}
