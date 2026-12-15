/** @file Verify stock package-manager selection and both public constructor callers after moving the installation. */
import assert from "node:assert/strict";
import {withoutEvidenceFields} from "./evidence-comparison.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {subtypeObserved,subtypeHosts,subtypePins} from "./candidate-direct-subtype.mjs";
import {originalDirectSubtype,subtypeHistoryPin} from "./repaired-direct-subtype-inputs.mjs";
import {directSubtypeKeys} from "./candidate-direct-subtype-receipts.mjs";
import {checkDirectSubtypeCapture} from "./repaired-direct-subtype-builds.mjs";
import {repairedSubtypeVerifier} from "./repaired-direct-subtype-origin.mjs";
import {signatureImage} from "./repaired-signature-applications.mjs";
import {composerSignatureImage} from "./stock-composer-signature-callers.mjs";
import {languageProofRustImage} from "./language-proof-rust-runtime.mjs";
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),routes=["ordinary-source","reviewed-ir"];
export const stockSubtypeControlPin="7705ad185621f033d5554236ff325491b79d83eefe966bf1ac60867dbed1e0ea";
const repairedStockOrigin={
	run: 49072932193
	, job: 150950412244
	, attempt: 1
	, log: "fb6cbb6685b997a010f4f1ad4b70784b5d852f4c5089dbb3edc1bd22b386ff30"
	, uploads: {
		"ordinary-source": {id: 16659456934,bytes: 206038417,digest: "sha256:3c1e6379072a3a7fec72a9b503b1570bbb0b1f64794d2a37eb770cebdaecd6a0"}
		, "reviewed-ir": {id: 16659077967,bytes: 206166146,digest: "sha256:d126102e90f6d191b383f174631f6b56d3f653d15ac848c833275c3c1f4edf8d"}}};
/**
 * Check the stock Subtype application at one deployment stage.
 *
 * @param h - Downstream host under review.
 * @param stage - Installation or relocation stage.
 * @param profile - Downstream consumer profile.
 * @param r - Recorded evidence for the selected release.
 */
export function checkStockSubtypeApp(h,stage,profile,r)
{
	assert.equal(hash(h),subtypeHistoryPin);const {product}=stage;
	assert.deepEqual([r.scope,r.stage,r.product,r.profile,r.rows.map(v=>v.route)],["stock-direct-subtype-applications",hash(stage),product,profile,routes]);
	assert.deepEqual([stage.scope,stage.source,Object.keys(stage.routes).sort()],["direct-subtype-stock-handoffs",subtypeHistoryPin,routes]);
	const target=subtypeHosts[profile].target;
	for(const [i,{route,archive,sources,receipt,app}] of r.rows.entries())
	{
		const old=h.records[route],s=stage.routes[route],f=old.packages[target],o=subtypeObserved(profile,old.fresh[profile]),[a]=old.release.archives[target];
		assert.deepEqual([s.tree,s.receipt,s.archives,s.programs[profile],archive,receipt,sources],[subtypePins.trees[route],old.release.receipt,old.release.archives,o.callers,a,old.release.receipt,o.callers]);
		const pair=o.outputs.map(v=>{assert.equal(v[0],v[1]);return v[0];});assert.equal(o.checks,4119);assert.equal(o.archive,a.sha256);
		if(profile==="dotnet")
		{
			assert.equal(app.image,signatureImage);assert.equal(app.applications.length,2);
			for(const [j,c] of app.applications.entries())
			{
				const name="StructuralSubtypes.Api",lib="lib/net8.0/LeanBridge.Structuralsubtypes.dll",rs=c.resolved;
				assert.deepEqual([c.archive,c.caller,c.api,c.receipt,c.files,c.runtime,c.sdk,c.image,c.version,c.first,c.relocated],
					[a.sha256,sources[j],f.api[lib],f.manifest,f.fileSet,f.runtime,{version: "8.0.424",allowPrerelease: false,rollForward: "disable"},signatureImage,"8.0.30",pair[j],pair[j]]);
				assert.match(rs.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
				assert.deepEqual(rs,{requested: {[name]: "[1.0.0, 1.0.0]"},resolved: name+"/1.0.0",archiveSha512: rs.archiveSha512,compile: lib,runtime: lib,feed: "prepared-only"});
				hex(c.host);hex(c.deployed);assert.equal(Object.keys(c.native).length,4);
				const ns=Object.fromEntries(Object.entries(c.native).map(([n,v])=>[n.replace("runtimes/linux-x64/native/","native/linux-x64/"),v]));
				assert.deepEqual(ns,old.packages["php-native"].composer.libs);
			}
		}else if(profile==="php-native")
		{
			const pkg="example/structuralsubtypes",tools=old.group.tools.php,files=f.composer.libs;
			const libs=Object.entries(files).filter(([n])=>/^native\/linux-x64\/libcomponent_[a-f0-9]{20}\.so$/u.test(n));assert.equal(libs.length,1);
			assert.equal(app.image,composerSignatureImage);assert.equal(app.applications.length,2);
			for(const [j,c] of app.applications.entries())
			{
				const res={stdout: pair[j],api: f.composer.api,component: libs[0][1].sha256},both={weak: res,strict: res};
				assert.deepEqual(c,{
					php: tools.version
					, phpSha256: tools.php
					, composerSha256: tools.composer
					, direct: {[pkg]: "1.0.0"}
					, resolved: {[pkg]: "1.0.0","brick/math": "1.0.0"}
					, observations: {installed: both,relocated: both}});
			}
		}else if(profile==="ruby")
		{
			const t=app.witness,rs=t.resolution,full="structuralsubtypes-1.0.0-x86_64-linux";
			assert.deepEqual([app.image,t.archive,t.inner,t.version,t.sources,t.runs],[signatureImage,a.sha256,f.inner,h.freshTools.ruby,o.callers,[pair,pair]]);
			assert.equal(t.rubyGemsLibyaml,"8ec1a697056e210011fb1a78dcaad321e2c42ba83154343df56bba1be92371c7");hex(t.files);hex(t.interpreter);
			assert.match(rs.toolVersion,/^\d+\.\d+\.\d+$/u);assert.deepEqual(rs,{
				requested: ["structuralsubtypes=1.0.0"]
				, selected: "structuralsubtypes"
				, version: "1.0.0"
				, manager: "gem"
				, toolVersion: rs.toolVersion
				, specs: [full+".gemspec"]
				, stdout: "Successfully installed "+full+"\n1 gem installed\n"
				, file: full+".gem"
				, archive: a.sha256});
		}else
		{
			assert.equal(profile,"rust");const t=app.witness,rs=t.resolution,reg="registry+https://github.com/rust-lang/crates.io-index";
			assert.deepEqual([app.image,app.rustc,app.cargo,t.archive,t.source,t.bounds,t.registry,t.inner,t.sourceRemoved,t.observations],
				[languageProofRustImage,h.freshTools.rustc,h.freshTools.cargo,a.sha256,...sources,f.vendor.archive,f.inner,true,[{relocated: false,outputs: pair},{relocated: true,outputs: pair}]]);
			assert.deepEqual(Object.keys(t.executables).sort(),["bounds","consumer"]);for(const d of [t.lock,t.manifest,...Object.values(t.executables)])hex(d);
			const selected=Object.fromEntries(old.release.contract.vendor.packages.map(p=>[p.directory,p.checksum]));selected["structuralsubtypes-1.0.0"]=a.sha256;
			assert.deepEqual(rs,{requested: ["structuralsubtypes=1.0.0"],selected,source: reg});
		}
		if(product===corpusCandidate)assert.deepEqual([stage.builds,stage.comparison,stage.origin.uploads[route],stage.origin.log,stage.origin.run,stage.origin.job,stage.origin.attempt,s.group],
			[null,h.comparison,old.upload,h.log,h.hosted.run,h.hosted.job,1,hash(old.group)]);
		else
		{
			assert.deepEqual([product,stage.builds.product,stage.builds.verifier,stage.builds.history,stage.builds.rows[i].route,stage.builds.rows[i].group],[workshopPackageProduct,product,repairedSubtypeVerifier,subtypeHistoryPin,route,s.group]);
			assert.equal(stage.origin.attempt,1);hex(stage.origin.log);assert.notEqual(stage.origin.uploads[route].id,old.upload.id);
		}
	}
}
/**
 * Check the paired Subtype installations for this host.
 *
 * @param h - Downstream host under review.
 * @param pair - Release and corresponding application observations.
 */
export function checkStockSubtypeRelease(h,pair)
{
	const {stage,apps}=pair;assert.deepEqual(Object.keys(apps).sort(),Object.keys(subtypeHosts).sort());
	for(const [p,r] of Object.entries(apps))checkStockSubtypeApp(h,stage,p,r);
	if(stage.product===workshopPackageProduct)
	{
		for(const k of ["run","job"])assert.ok(Number.isSafeInteger(stage.origin[k])&&stage.origin[k]>0&&stage.origin[k]!==h.hosted[k]);
		assert.deepEqual(Object.keys(stage.origin.uploads).sort(),routes);
		const uploads=new Set();for(const a of Object.values(stage.origin.uploads))
		{
			assert.ok(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.bytes<=320*2**20);
			assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);uploads.add(a.id);
		}assert.equal(uploads.size,2);
		const roots=new Set();assert.deepEqual(stage.builds.rows.map(r=>r.route),routes);assert.equal(stage.comparison,hash(Object.fromEntries(stage.builds.rows.map(r=>[r.route,r.group]))));
		for(const row of stage.builds.rows)
		{
			const old=h.records[row.route];assert.equal(row.builds.length,2);assert.equal(row.trials.length,2);assert.notEqual(row.trials[0].original,row.trials[1].original);
			for(const [i,c] of row.builds.entries())
			{
				hex(c.config);assert.equal(c.config,row.builds[0].config);checkDirectSubtypeCapture(c,old,row.route,i?"second":"first",c.config,roots);
				assert.equal(row.trials[i].semantic,old.group.trials[i].semantic);hex(row.trials[i].original);
			}
		}assert.equal(roots.size,8);
	}
}

/**
 * Compare stable package and caller facts, not path-dependent hashes of freshly compiled downstream binaries.
 *
 * @param history - Original producer records for the release.
 * @param controlRaw - Original installation receipt bytes.
 * @param repaired - Repaired release and application evidence.
 * @param existing - Positions already credited to other installations.
 */
export function stockDirectSubtypePositions(history,controlRaw,repaired,existing)
{
	assert.equal(sha256(controlRaw),stockSubtypeControlPin);const control=JSON.parse(controlRaw);
	assert.deepEqual([control.stage.product,repaired.stage.product],[corpusCandidate,workshopPackageProduct]);
	checkStockSubtypeRelease(history,control);checkStockSubtypeRelease(history,repaired);
	for(const p of Object.keys(subtypeHosts))for(const [i,{app}] of repaired.apps[p].rows.entries())
	{
		const prev=control.apps[p].rows[i].app;
		if(p==="dotnet")
		{
			const installed=a=>a.applications.map(v=>withoutEvidenceFields(v,"deployed"));
			assert.deepEqual(installed(app),installed(prev));
		}else if(p==="rust")
		{
			const installed=v=>withoutEvidenceFields(v,"executables");
			assert.deepEqual(installed(app.witness),installed(prev.witness));
		}else assert.deepEqual(app,prev);
	}
	const ids=directSubtypeKeys(history,"native");assert.equal(new Set(ids).size,8);
	for(const id of ids)assert.ok(!existing.has(id),"already credited: "+id);return ids;
}
/**
 * Collect installed direct Subtype positions from the authenticated receipts.
 *
 * @param bytes - Read a retained receipt by relative path.
 * @param existing - Positions already credited to other installations.
 */
export async function installedDirectSubtype(bytes,existing)
{
	const raw=await bytes("direct-subtype-installs.json");assert.equal(sha256(raw),"59e03973ef4c0977c55ec58367ce330c8db69e05d4cedaa5e4c772e9b6d2767c");
	const r=JSON.parse(raw);assert.deepEqual(r.stage.origin,repairedStockOrigin);
	return stockDirectSubtypePositions(await originalDirectSubtype(),await bytes("direct-subtype-install-control.json"),r,existing);
}
