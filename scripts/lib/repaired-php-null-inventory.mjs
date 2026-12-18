/** @file Qualify only current-product PHP nullable archives, never the historical installer rehearsals. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hostNullProjection,hostNullArities,hostNullReviewedIr} from "../../tests/helpers/host-null-fixture.mjs";
import {phpHostNullSettings} from "../../tests/helpers/php-host-null-fixture.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";
import {scriptingPositions} from "./candidate-scripting-null-author.mjs";
import {checkPhpNullCapture,phpNullBuildControl} from "./repaired-php-null-builds.mjs";
import {checkPhpNullInstalls,phpNullInstallControl} from "./repaired-php-null-installs.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const digest=v=>sha256(canonicalJson(v)),hash=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const routes=["ordinary-source","reviewed-ir"];
export const phpNullVerifier="71fbdfd4a64390a221232bd15a00b298e7daa9ef";
const jobLog="0314dcf3f08036db7f52ace607e34bc8c876f3fbe7c729783a3d4bd8e0c4ad87";
export const phpNullOrigins={
	"php-native": {upload: 16648621497,bytes: 103203694,digest: "sha256:29e2be98e086ae9d05966bdf4c2f9929f96b521134f0855a58a86bec9323e778",log: jobLog}
	, "php-wasm": {upload: 16649120928,bytes: 4862018,digest: "sha256:5ee663bcc0ca25e07f60d6386fe48dca56cf635b0c6496e56cfff9cb5f9c9d61",log: jobLog}
};
const receiptPins={"php-native": "1063d3fe0369f5a6674878e0c7c239309cedb78342407c099dff54a01e37dfe7","php-wasm": "60dc222c2b3bf29909d10fbe4d6ff81f41b6ea5f15989573b568947b9a475b06"};
/**
 * Read the installed PHP nullable-package receipts for each host profile.
 *
 * @param read - Read the retained receipt bytes by name.
 * @param existing - Positions already credited by other release receipts.
 */
export async function installedPhpNullBatch(read,existing)
{
	const ids=[];for(const [profile,pin] of Object.entries(receiptPins))
	{
		const raw=await read(profile+"-null.json");assert.equal(sha256(raw),pin);
		ids.push(...await qualifyRepairedPhpNull(JSON.parse(raw),profile,new Set([...existing,...ids])));
	}assert.equal(ids.length,20);return ids;
}

/**
 * Origin is supplied from Actions' artifact metadata and the job log, independently of the replay.
 *
 * @param r - Receipt for the repaired release.
 * @param profile - PHP host configuration under test.
 * @param existing - Positions already credited by other release receipts.
 */
export async function qualifyRepairedPhpNull(r,profile,existing)
{
	assert.ok(["php-native","php-wasm"].includes(profile));const wasm=profile==="php-wasm";
	const {upload,bytes,digest: archive,log}=phpNullOrigins[profile];
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,r.profile],
		[1,"repaired-installed-php-host-null-"+(wasm?"wasm":"native"),workshopPackageProduct,phpNullVerifier,profile]);
	assert.deepEqual(r.hosted,{run: 49048156323,job: 150870493332,attempt: 1,conclusion: "success",upload,bytes,digest: archive});
	assert.ok(Number.isSafeInteger(upload)&&upload>0&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=(wasm?185:230)*2**20);
	assert.match(archive,/^sha256:[0-9a-f]{64}$/u);hash(log);assert.equal(r.log,log);
	const old=await phpNullBuildControl(profile,r.inputs),control=await phpNullInstallControl(profile);
	assert.notEqual(upload,old.hosted.upload);checkPhpNullInstalls(profile,r,control);
	const review=hostNullReviewedIr(),positions=installedNullPositions(review);assert.deepEqual(positions,scriptingPositions);
	assert.equal(r.reviewSha,digest(review));assert.equal(r.reviewSha,old.reviewSha);
	const roots=new Set(),records=[];assert.deepEqual(r.records.map(v=>v.pass),["first","second"]);
	for(const {comparison,...rec} of r.records)
	{
		hash(rec.report);hash(rec.tap);assert.equal(comparison,digest(rec));records.push(rec);
		assert.deepEqual(rec.validation,{profile,routes,positions,executions: wasm?24:4,packagesVerified: true});
		assert.equal(rec.facts.length,2);assert.equal(rec.captures.length,2);
		for(const [i,route] of routes.entries())
		{
			const {tree,binding,model,receipt,packages,runtime}=r.rows[i],fact=rec.facts[i];assert.equal(r.rows[i].route,route);
			const sdk=wasm?"php-wasm-copied-v1":"native-library-v1";
			assert.deepEqual(fact,{route,tree,binding,model,receipt,packages,profile: {id: sdk,bindingIrSha256: binding,runtimeIdentity: runtime}});
			for(const v of [tree,binding,model,receipt,runtime])hash(v);
			assert.deepEqual(packages.map(p=>[p.role,p.ecosystem,p.name]),old.rows[i].packages.map(p=>[p.role,p.ecosystem,p.name]));
			const coord=({ecosystem,name,version})=>({ecosystem,name,version});
			for(const p of packages)
			{
				assert.deepEqual([p.target,p.profile,p.runtimeIdentity,p.artifacts.length],[profile,sdk,runtime,1]);
				const expected=p.role==="api"?["runtime","component"]:wasm&&p.role==="component"?["runtime"]:[];
				assert.deepEqual(p.requires,expected.map(role=>coord(packages.find(k=>k.role===role))));
				assert.ok(Number.isSafeInteger(p.artifacts[0].bytes)&&p.artifacts[0].bytes>0);hash(p.artifacts[0].sha256);
			}
			const cfg={
				schemaVersion: 1
				, modules: ["HostNullDemo"]
				, hostProjections: [hostNullProjection]
				, targets: {[profile]: phpHostNullSettings[wasm?"wasm":"native"]}
				,
				...i===0?{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities}:{}};
			checkPhpNullCapture(rec.captures[i],profile,fact,cfg,old.rows[i],roots);
		}
	}
	assert.equal(roots.size,8);assert.equal(r.rows[0].runtime,r.rows[1].runtime);
	for(const k of ["tree","binding","model","receipt"])assert.notEqual(r.rows[0][k],r.rows[1][k]);
	assert.equal(r.comparison,digest({schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,profile,inputs: r.inputs,reviewSha: r.reviewSha,records}));
	const ids=routes.flatMap(route=>positions.map(pos=>[profile,"host-null",route,pos].join("/")));
	for(const k of ids)assert.ok(!existing.has(k),k);return ids;
}
