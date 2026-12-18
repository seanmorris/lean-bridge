/** @file Recover the exact author-reviewed bytes from independently authenticated, previously installed releases. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {reviewedContractDifference} from "../src/analyze/reviewed-source.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {checkedReceiptPins} from "./lib/successor-npm-checked-inventory.mjs";
import {callbackCheckedRecordReviewedIr} from "../tests/helpers/callback-checked-record-fixture.mjs";
import {callbackSubtypeReviewedIr} from "../tests/helpers/callback-subtype-fixture.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";

const selections={
	"callback-checked-record": ["c91d88822bb12b77356d7d136099bf34b4b19280cb483206df3424b3893ecdd8","ac43fd58f3961ff5d5f5ec5bc95ffddd25af10d03e05281826a5211fce33d0d8",callbackCheckedRecordReviewedIr]
	, "callback-subtype": ["8ceff8066b1665d1baefa76d6d3bba26075fdb6100a2e6fb47decd8a5c223bcd","f668e33a5f9b1ad8ba9033b207701849c013b121626804e92ab78ea8efeb76f2",callbackSubtypeReviewedIr]
};
const args=process.argv.slice(2),successor=args[0]==="--successor";
const [suite,dest,saved,...extra]=successor?args.slice(1):args;assert.ok(Object.hasOwn(selections,suite) && dest && !extra.length);
const [donor,expected,review]=selections[suite],file=successor?"successor-c601940/npm-"+suite+"-hosted.json":"candidate-226b7fe8/npm-"+suite+".json";
const bytes=await readFile(new URL("../docs/evidence/"+file,import.meta.url)),[pin,id,size,zip]=checkedReceiptPins[suite];
assert.equal(sha256(bytes),successor?pin:donor);const r=JSON.parse(bytes),h=r.hosted;
assert.deepEqual([r.candidate,r.scope,h.attempt,h.conclusion],[successor?successorNpmProduct:corpusCandidate,successor?"successor-stock-npm-callbacks":"installed-npm-"+suite,1,"success"]);
if(successor)assert.deepEqual([r.suite,h.run,h.job,h.upload,h.bytes,h.digest,h.suiteConclusion],[suite,48953127641,150564799181,id,size,"sha256:"+zip,"success"]);
const rows=successor?r.base.rows:r.rows,comparison=successor?sha256(canonicalJson(r.base)):r.comparison;
const recovered=await withBoundedCandidateArchive({id: h.upload,digest: h.digest,size_in_bytes: h.bytes},saved,80,async root=>{
	assert.equal(sha256(await readFile(join(root,"comparison.json"))),comparison);const copies=[];
	for(const pass of ["first","second"])
	{
		const pair={};let reference;assert.deepEqual(rows.map(x=>x.route),["ordinary","reviewed"]);
		for(const row of rows)
		{
			const dir=join(root,pass,"records",row.route,"handoff"),rb=await readFile(join(dir,"component-package-receipt.json")),receipt=JSON.parse(rb);
			assert.equal(sha256(rb),row.receipt);assert.match(receipt.package.archive,/^[\w.-]+\.tgz$/u);
			const tar=await readFile(join(dir,receipt.package.archive));assert.equal(sha256(tar),row.component);const app=readClosedPackageTarGz(tar,{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
			const bundle=app.get("metadata/component-release-bundle.json"),ir=app.get("metadata/binding-ir.json");
			assert.equal(sha256(bundle),receipt.componentBundleSha256);assert.equal(sha256(ir),row.ir);pair[row.route]=JSON.parse(ir);
			const refs=JSON.parse(bundle).files.filter(f=>f.path.startsWith("source/") && f.path.endsWith(".binding-ir.json"));
			if(row.route==="ordinary")assert.deepEqual(refs,[]);
			else
{assert.equal(refs.length,1);[reference]=refs;assert.equal(reference.path,"source/api.binding-ir.json");assert.equal(reference.sha256,expected);}
		}
		const author=review(pair.ordinary),text=canonicalJson(author);assert.equal(reviewedContractDifference(author,pair.reviewed),null);
		assert.deepEqual([sha256(text),Buffer.byteLength(text)],[reference.sha256,reference.bytes]);copies.push(text);
	}
	assert.equal(copies[0],copies[1]);return copies[0];
});
if(dest!=="--verify")await writeFile(resolve(dest),recovered,{flag: "wx"});
console.log(suite+": verified "+Buffer.byteLength(recovered)+" submitted review bytes ("+expected+") from both original builds; no new matrix credit.");
