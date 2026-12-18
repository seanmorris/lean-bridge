/** @file Stock offline Composer app against the original, authenticated, unmodified release ZIPs. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {composerHostSpec,composerHostIds} from "./lib/candidate-composer-signature-replay.mjs";
import {composerSignatureHistory,composerSignatureHistoryPin} from "./lib/repaired-composer-signature-builds.mjs";
import {stockComposerSignatureRoute} from "./lib/stock-composer-signature-callers.mjs";
const [suite,out,...extra]=process.argv.slice(2),h=await composerSignatureHistory(),rows=h.suites[suite];assert.ok(rows&&out&&!extra.length);
const origin=fetchCandidateTrialOrigin(composerHostSpec,composerHostIds);assert.deepEqual([origin.log,origin.comparison],[h.log,h.comparison]);
const installs=[];for(const [route,r] of Object.entries(rows))
{
	const key=suite+"-"+route,a=origin.uploads[key],pin=h.hosted.uploads[key];assert.deepEqual([a.id,a.size_in_bytes,a.digest],[pin.upload,pin.bytes,pin.digest]);
	installs.push(await withBoundedCandidateArchive(a,null,220,root=>stockComposerSignatureRoute(corpusCandidate,suite,route,join(root,"handoff"),r)));
	console.log("Stock Composer replayed",suite,route);
}
const raw=canonicalJson({scope: "stock-composer-signature-control",product: corpusCandidate,suite,history: composerSignatureHistoryPin,hosted: h.hosted,comparison: h.comparison[suite],log: h.log,installs});
await writeFile(out,raw,{flag: "wx"});console.log(suite,sha256(raw));
