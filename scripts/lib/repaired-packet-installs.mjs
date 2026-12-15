/** @file Match each exact packet field to its verified consumer, public API and actual downstream resolution. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {portablePacketKeys,portableRecursiveFieldKeys} from "./candidate-portable-packet-cells.mjs";
import {portablePacketHosts,portablePacketRoutes as routes,portablePacketPins} from "./candidate-portable-packet-inputs.mjs";
import {comparePortableInstalls} from "./successor-portable-checked-replay.mjs";
import {checkPortableResolver} from "./successor-portable-checked-resolution.mjs";
import {checkRecursivePacketCapture} from "./repaired-recursive-packet-build.mjs";
import {recursiveReviewedIr} from "../../tests/helpers/recursive-fixture.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u),hosts=Object.keys(portablePacketHosts),passes=["first","second"];
export const packetVerifier="dfeca0cf2bae534a0195008c2eead8cf5fa270c7",packetArchiveParent="3800e7b5b264d3eacb127147b8523dadf1ae37fa2026650ed499d2c83e3f7fee";
export const packetStockImage="sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
export const repairedPacketEvidence={
	aliases: {
		control: "bd72d3cc989ca766123e0c70d53e124d45313033cb69aba14254760ad443191a"
		, producer: "6a881ec760b0ace395d4fc6ecdd6137de4f205da3fb32032f984ab5cbace134e"
		, installs: "3ba4d4100a7b3e8d4f800e5dadbc08a24a89720fda53e105b82dbe533bd7f076"
		, log: "5acdde13464cf3c7dee4bf5f2e77b85f864770178ecd08ed774b27a1a03620c1"
		, hosted: {attempt: 1,run: 49053680135,job: 150888436632
			, uploads: {
				"ordinary-source": {upload: 16651102066,bytes: 154747512,digest: "sha256:a5e1cd95e2aafa32dbc75a516ba7b38d48ebeeacd7d1334bb468ea6abb2e1b97"}
				, "reviewed-ir": {upload: 16651052548,bytes: 155041933,digest: "sha256:bfad88c249b0d1fdc8176b987b35835be940a837233c6733194651413cd0d0ba"}}}}
	, variants: {
		control: "0c4f3acdae7841ded289dcd0783e78d7f3715d1f356438059747631ed41b3820"
		, producer: "19a0d4c28dd312c249d5fba64375065941d96cff18a8eb878f4b88343d0cc318"
		, installs: "56e3e33be4c0bfce50efdb4e509b17e62b07a063d21d882016775581d0bb7c4a"
		, log: "62a1b24b2d4fbddac02d200803d0f93b8424510b7a61ab9a6ccc5f8e8b83ce33"
		, hosted: {attempt: 1,run: 49054587185,job: 150891417541
			, uploads: {
				"ordinary-source": {upload: 16651705222,bytes: 154844103,digest: "sha256:f7552bee0533e223fbf2f002070bb4d0a3f588d1b31273f083f76bffe61227c1"}
				, "reviewed-ir": {upload: 16650723613,bytes: 155035433,digest: "sha256:2f94040c240daf2ecc448731b3b214cf3e7b9765b4547414d5a2a379cab68d21"}}}}
	, recursive: {
		control: "f8a5e7779331ab220005b6993b2cf2caa3c085f78b0ee9ea43767e93383b8f4f"
		, producer: "b4fd2fd64e2d9c51b2ae9e4f65245f568f94d7c833c5806141d6bf64c6dd1cc2"
		, installs: "a20dae76fec6c6f2f517be7ab40773d8d766ce8733cf325927a55f6a32728695"
		, log: "33038a00a16c6b52c619b96d26c2b51d61956be1081842f7a244926d4fb0c897"
		, hosted: {attempt: 1,run: 49202312857,job: 151362494283
			, uploads: {
				"ordinary-source": {upload: 16713187278,bytes: 155012162,digest: "sha256:a559f8ca566a62581432be9dba564e18d79ee879d91ca575c4418b9e44ad0a89"}
				, "reviewed-ir": {upload: 16713880280,bytes: 155176360,digest: "sha256:47ec45c33ac065d98504b2509624a1a012cb4da8d0cba549f1a09148e9cbe301"}}}}
};
/**
 * Recover the original Packet control for this suite.
 *
 * @param bytes - Original archive or receipt bytes.
 * @param suite - Selected application or signature suite.
 */
export function originalPacketControl(bytes,suite="aliases")
{
	assert.ok(Object.hasOwn(portablePacketPins,suite));
	const recursive=suite==="recursive";
	assert.equal(sha256(bytes),recursive?"16386c0b840f450bbe250645ebeb825f65687b5accb0c3f6ac267d2da6ce78a9":packetArchiveParent);
	const r=JSON.parse(bytes);assert.equal((recursive?portableRecursiveFieldKeys:portablePacketKeys)(r).length,recursive?6:18);return r;
}
/**
 * Qualify stock resolution and relocation on two Python floors, Ruby, and Rust (including two rustc type errors).
 *
 * @param suite - Selected application or signature suite.
 * @param r - Installation evidence for the selected release.
 * @param original - Original input or control for this comparison.
 * @param producer - Verified producer receipt.
 */
export function checkPacketApplications(suite,r,original,producer=null)
{
	assert.ok(Object.hasOwn(portablePacketPins,suite));const current=producer!==null,product=current?workshopPackageProduct:corpusCandidate;
	assert.deepEqual([r.schemaVersion,r.suite,r.product,r.image,r.routes.map(e=>e.route)],[1,suite,product,packetStockImage,routes]);
	const historical=original.suites[suite],facts=current?producer:historical,tools=new Map();
	for(const [i,entry] of r.routes.entries())
	{
		const route=routes[i],{origin,receipt,applications}=entry,uploads=current?producer.hosted.uploads:original.hosted.uploads;
		const upload=uploads[current?route:suite+"-first-"+route],from=current?producer:original;
		assert.deepEqual(origin,{product,suite,route,run: from.hosted.run,job: from.hosted.job,log: from.log,upload,release: facts.records[route].first.trial.release});
		const {release}=origin;assert.equal(hash(receipt),release.receipt);assert.deepEqual(receipt.source,{treeSha256: release.sourceTree});
		assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);assert.deepEqual(applications.map(x=>x.profile),hosts);
		for(const [j,local] of applications.entries())
		{
			const h=hosts[j],{target}=portablePacketHosts[h],pkg=receipt.packages.find(p=>p.target===target),p=facts.records[route].first.packages[h];
			assert.deepEqual([local.product,local.suite,local.image,local.route,local.receipt],[product,suite,packetStockImage,route,release.receipt]);
			assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.ecosystem,pkg.artifacts],[suite+"-api","1.0.0","component",target,[release.archives[target]]]);
			assert.equal(p.archive,pkg.artifacts[0].sha256);assert.equal(local.trials.length,h==="python"?2:1);assert.equal(local.identities.length,2);
			assert.deepEqual(local.identities.map(t=>t.file),h==="rust"?["bin/rustc","bin/cargo"]:h==="python"?["bin/python3.11","bin/python3.12"]:["bin/ruby","bin/gem"]);
			for(const t of local.identities)hex(t.sha256);
			if(tools.has(h))assert.deepEqual(local.identities,tools.get(h));else tools.set(h,local.identities);
			if(h==="rust")
			{assert.match(local.identities[0].version,/^rustc 1\.90\.0 /u);assert.match(local.identities[1].version,/^cargo 1\.90\.0 /u);}
			else if(h==="ruby")assert.match(local.identities[0].version,/^ruby 3\.3\.12 /u);
			else assert.deepEqual(local.identities.map(t=>t.version),["Python 3.11.18","Python 3.12.16"]);
			for(const [n,t] of local.trials.entries())
			{
				const earlier=historical.records[route].first.trial.clients[h][n];
				checkPortableResolver(suite+"-api",{profile: h,trace: t,pkg,client: earlier.source,bounds: earlier.bounds,vendor: release.vendor,version: ["3.11.18","3.12.16"][n],requires: p.requires});
				assert.deepEqual(t.observations,[false,true].map(relocated=>({relocated,outputs: [suite+"-packet:2\n",portablePacketPins[suite].output]})));
				for(const k of ["archive","source","bounds","observations"])assert.deepEqual(t[k],earlier[k]);
				if(h!=="ruby")assert.equal(t.inner,p.inner);
				if(h==="rust")
				{
					assert.deepEqual([t.probes,t.registry,t.sourceRemoved],[earlier.probes,earlier.registry,true]);
					assert.deepEqual([t.probes.exit,t.probes.sites],[101,[3,4]]);
				}else assert.equal(t.interpreter,local.identities[n].sha256);
				if(current)for(const pass of passes)comparePortableInstalls(h,facts.records[route][pass].trial.clients[h][n],t);
			}
		}
	}
}
/**
 * Both compiled products must retain the original fields, binary archives, and observable caller behavior.
 *
 * @param suite - Selected application or signature suite.
 * @param original - Original input or control for this comparison.
 * @param control - Original installation results used as the comparison baseline.
 * @param p - Producer of the repaired Packet release.
 * @param current - Installation evidence for the repaired Packet release.
 * @param pin - Expected workflow metadata and evidence digests.
 * @param existing - Positions already credited to other installations.
 */
export function repairedPacketPositions(suite,original,control,p,current,pin,existing)
{
	const recursive=suite==="recursive",verifier=recursive?"5ed1a3549ceabf3422beaf747862d618db2cfa6c":packetVerifier;
	assert.deepEqual([p.product,p.verifier,p.suite,p.hosted,p.log],[workshopPackageProduct,verifier,suite,pin.hosted,pin.log]);
	const old=original.suites[suite];assert.deepEqual(p.fields,old.fields);assert.deepEqual(Object.keys(p.records).sort(),routes);
	assert.deepEqual(Object.keys(p.groups).sort(),routes);const roots=new Set(),comparisons={};
	for(const route of routes)
	{
		const g=p.groups[route],prior=old.groups[route];assert.deepEqual([g.candidate,g.route,g.verifier,g.sources,g.bounds],[workshopPackageProduct,route,verifier,prior.sources,prior.bounds]);
		assert.deepEqual(g.compilations.map(c=>c.pass),passes);
		for(const [i,pass] of passes.entries())
		{
			const {trial: t,packages}=p.records[route][pass],before=old.records[route][pass],b=g.compilations[i];
			assert.deepEqual([t.pass,t.route,t.release,packages],[pass,route,before.trial.release,before.packages]);
			if(recursive)
			{
				const review=recursiveReviewedIr(),config={schemaVersion: 1,modules: ["Recursive"],targets: Object.fromEntries(["pypi","rubygems","cargo"].map(target=>[target,{name: "recursive-api",version: "1.0.0"}])),...route==="ordinary-source"?{exports: review.declarations.map(d=>d.source.declaration)}:{}};
				checkRecursivePacketCapture(b,{route,pass,config,review,release: t.release,roots});
			}else
			{
				assert.deepEqual([b.binding,b.archives],[t.release.binding,Object.values(t.release.archives).map(a=>a.sha256).sort()]);
				for(const v of [b.project,b.output])
				{hex(v);assert.ok(!roots.has(v));roots.add(v);}
			}
			const semantic=Object.fromEntries(Object.entries(t.clients).map(([h,ts])=>[h,ts.map(({archive,source,bounds,observations})=>({archive,source,bounds,observations}))]));
			assert.deepEqual(g.trials[i],{semantic: hash({release: t.release,observations: semantic}),original: hash(t)});assert.equal(g.trials[i].semantic,prior.trials[i].semantic);
		}
		assert.notEqual(g.trials[0].original,g.trials[1].original);comparisons[route]=hash(g);
	}
	assert.equal(roots.size,8);assert.equal(hash(comparisons),p.comparison);
	checkPacketApplications(suite,control,original);checkPacketApplications(suite,current,original,p);
	const ids=hosts.flatMap(h=>routes.flatMap(route=>p.fields.map(f=>[h,f.shape,route,f.position].join("/"))));
	const expected=recursive?portableRecursiveFieldKeys(original):portablePacketKeys(original).filter(k=>k.includes("/alias/")===(suite==="aliases"));
	assert.deepEqual([...ids].sort(),expected.sort());assert.equal(ids.length,suite==="variants"?12:6);
	for(const id of ids)assert.ok(!existing.has(id),id);return ids;
}
/**
 * Read the retained Packet receipts and return installed field positions.
 *
 * @param bytes - Read retained evidence bytes by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedPacketPositions(bytes,existing)
{
	const old=originalPacketControl(await bytes("../candidate-226b7fe8/portable-packet-fields.json")),ids=[];
	for(const [suite,pin] of Object.entries(repairedPacketEvidence))
	{
		const original=suite==="recursive"?originalPacketControl(await bytes("../candidate-226b7fe8/portable-recursive-field.json"),suite):old;
		const v={};for(const k of ["control","producer","installs"])
		{
			const raw=await bytes("packet-"+suite+"-"+k+".json");assert.equal(sha256(raw),pin[k]);v[k]=JSON.parse(raw);assert.equal(canonicalJson(v[k]),raw.toString());
		}
		ids.push(...repairedPacketPositions(suite,original,v.control,v.producer,v.installs,pin,new Set([...existing,...ids])));
	}
	return ids;
}
