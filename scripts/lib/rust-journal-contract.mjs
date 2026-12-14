/** @file Keep direct synchronous IO, declared EIO errors and ordinary Result data distinct. */
import assert from "node:assert/strict";
export const rustJournalReview="4be8cfea5c76a24aa09bd15a13ff3ae0477729ae6d009c46ab12ec90926503f5";
export const rustJournalManifest='[package]\nname="journal-user"\nversion="1.0.0"\nedition="2021"\n[dependencies]\njournal-rs="=1.0.0"\n[profile.dev]\ndebug=0\nincremental=false\n';
export const rustJournalLine="counts:[0, 4294967295, 0, 7]; typed:8; io-errors:2; wrong-thread:true; recovered:7\n";
/**
 * Require exactly the component and its automatic, non-async shared runtime.
 *
 * @param packages - Records from the verified package-set receipt.
 */
export function journalCratePair(packages)
{
	assert.equal(packages.length,2);const single=xs=>{assert.equal(xs.length,1);return xs[0];},component=single(packages.filter(p=>p.role==="component")),provider=single(packages.filter(p=>p.role==="runtime"));
	for(const p of packages)
	{
		assert.deepEqual([p.target,p.ecosystem,p.profile,p.artifacts.length,p.runtimeIdentity],["cargo","cargo","native-rust-io-v1",1,component.runtimeIdentity]);assert.equal(p.artifacts[0].path,"archives/"+p.name+"-"+p.version+".crate");assert.match(p.artifacts[0].sha256,/^[a-f0-9]{64}$/u);assert.ok(p.artifacts[0].bytes>0);
	}
	assert.deepEqual([component.name,component.version,provider.name,component.runtimeDelivery,provider.runtimeDelivery],["journal-rs","1.0.0","lean-bridge-task-runtime","dependency","provided"]);assert.match(provider.version,/^1\.0\.0-r[a-f0-9]{64}$/u);assert.deepEqual(provider.requires,[]);assert.deepEqual(component.requires,[{ecosystem: "cargo",name: provider.name,version: provider.version}]);return {component,provider};
}
/**
 * Check all six original direct declarations and the two independent error channels.
 *
 * @param ir - Interface reopened from the exact component archive.
 */
export function checkJournalSites(ir)
{
	assert.equal(ir.schemaVersion,3);assert.deepEqual(ir.declarations.map(d=>d.name),["bump","choose","count","echo","read","store"]);const effects={bump: "BaseIO",choose: "EIO",count: "BaseIO",echo: "pure",read: "IO",store: "IO"};
	for(const d of ir.declarations)
	{
		assert.deepEqual([d.id,d.source.declaration,d.source.producer,d.resultMode,d.source.extensions["lean-lang.org/effect"],d.effects.includes("async")],["lean:Journal."+d.name,"Journal."+d.name,"lean","value",effects[d.name],false]);
		assert.equal(d.source.extensions["lean-lang.org/delivery"],undefined);assert.deepEqual(d.capabilities,["read","store"].includes(d.name)?["capability:native.filesystem"]:[]);
		const errors=d.name==="choose"?["error:EIO.Journal.choose"]:["read","store"].includes(d.name)?["error:IO.Error"]:[];assert.deepEqual(d.failure,{errors,mode: errors.length?"declared":"none",unexpected: "poison-runtime"});
	}
	const choose=ir.declarations.find(d=>d.name==="choose");assert.equal(choose.result.type.constructor,"result");assert.deepEqual(ir.errors.find(e=>e.id==="error:EIO.Journal.choose").payload,choose.result.type);
}
/**
 * No direct runtime dependency, path patch, async feature or reactor may be introduced by the caller.
 *
 * @param graph - Actual locked Cargo metadata.
 * @param component - Verified component coordinates.
 * @param provider - Verified shared runtime coordinates.
 */
export function checkJournalCargoGraph(graph,component,provider)
{
	const single=xs=>{assert.equal(xs.length,1);return xs[0];},find=n=>single(graph.packages.filter(p=>p.name===n)),node=p=>single(graph.resolve.nodes.filter(n=>n.id===p.id)),app=find("journal-user"),comp=find(component.name),prov=find(provider.name),registry="registry+https://github.com/rust-lang/crates.io-index";
	assert.equal(graph.resolve.root,app.id);assert.deepEqual(app.dependencies.map(d=>d.name),[component.name]);assert.deepEqual(node(app).deps.map(d=>d.pkg),[comp.id]);const children=node(comp).deps.map(d=>single(graph.packages.filter(p=>p.id===d.pkg)).name).sort();assert.deepEqual(children,[provider.name,"num-bigint","sha2"]);assert.deepEqual([node(prov).features,node(prov).deps],[[],[]]);assert.deepEqual([comp.source,comp.version,prov.source,prov.version],[registry,component.version,registry,provider.version]);assert.ok(!graph.packages.some(p=>["async-io","futures-core","polling"].includes(p.name)));return {direct: [component.name],componentDependencies: children,provider: {name: prov.name,version: prov.version,features: [],dependencies: []}};
}
