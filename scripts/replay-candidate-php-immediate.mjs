/** @file Replay both PHP Dials builds and compare their installed iterator clients. */
import assert from "node:assert/strict";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {replayDials} from "./lib/candidate-dials-trial-replay.mjs";
import {phpDialsProducer,readPhpDialsZip,checkPhpDialsInstall} from "./lib/candidate-php-dials-archive.mjs";
import {installPhpDials} from "./lib/candidate-php-immediate-install.mjs";
const {verifier}=phpDialsProducer,limit=192;
const spec={
	verifier
	, groups: dialsRoutes
	, workflow: "candidate-php-immediate.yml"
	, tag: "ci/vo1224-php-immediate/"
	, title: "Install the exact native PHP Dials ZIPs with Composer and exercise synchronous iterators"
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Verify both revisions and prepare native PHP, Composer and Lean"
		, "Produce both native PHP author selections twice and run the installed applications"
		, ...dialsRoutes.map(r=>"Retain "+r+" Dials Composer archives and observations")]
	, start: "clean native PHP Dials build and Composer install"
	, finish: "Verified native PHP Dials groups: "
	, uploads: Object.fromEntries(dialsRoutes.map(r=>[r,["php-immediate-"+r+"-",limit]]))};
await replayDials({
	target: "php-native"
	, treePin: "c331316a8c5711ba79fa8f858e58a203bc3f458adb57bd40a01ee788e1b85ed4"
	, sourcesPin: "4737fe96d73b08ba5d8d8aa6362d2d529c9da7951948860bc66454fbeb241539"
	, producer: phpDialsProducer
	, scope: "installed-native-php-synchronous-iterator"
	, title: "native PHP Dials"
	, spec
	, readArchive: readPhpDialsZip
	, packageFields: v=>({package: v.package})
	, check: checkPhpDialsInstall
	, install: installPhpDials
	, /**
	 * Check independent PHP artifacts against their shared runtime or provider.
	 *
	 * @param a - First Dials build.
	 * @param b - Second Dials build.
	 */
	compareBuilds(a,b){assert.notEqual(a.package.artifacts[0].sha256,b.package.artifacts[0].sha256);assert.equal(a.package.runtimeIdentity,b.package.runtimeIdentity);}
	, /**
	 * Compare the fresh PHP installation with the original run.
	 *
	 * @param fresh - Replayed observations.
	 * @param first - Original observations.
	 */
	compareInstalled(fresh,first){assert.deepEqual(fresh,first);}
});
