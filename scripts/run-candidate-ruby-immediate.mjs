/** @file Use the shared four-build Dials gate without changing the original Ruby receipt contract. */
import assert from "node:assert/strict";
import {realpath} from "node:fs/promises";
import {join} from "node:path";
import {dialsOrdinaryRubyTree} from "./lib/candidate-dials.mjs";
import {runDialsProducer} from "./lib/candidate-dials-producer.mjs";
import {installDials} from "./lib/candidate-ruby-immediate-install.mjs";
await runDialsProducer({
	target: "rubygems"
	, treePin: dialsOrdinaryRubyTree
	, sourcesPin: "7df7364557063066922db1fac28813f4d93c15082a4e438da5b51638f21dfa28"
	, start: (r,p)=>"Starting independent Ruby Dials "+r+" "+p
	, installed: (r,p)=>"Installed independent Ruby Dials "+r+" "+p+" "
	, finish: "Verified installed Ruby Dials groups: "
	, /**
	 * Require one Ruby component and return its archive metadata.
	 *
	 * @param packages - Published packages for this route.
	 */
	inspect(packages){assert.equal(packages.length,1);const [pkg]=packages;
		assert.deepEqual([pkg.name,pkg.target,pkg.profile,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],["dials","rubygems","native-ruby-io-v1","embedded",[],1]);return {package: pkg};}
	, /**
	 * Install the selected gem and exercise its iterator clients.
	 *
	 * @param dir - Release directory.
	 * @param packages - Single verified Ruby package.
	 * @param packages."0" - Component gem selected for installation.
	 * @param inputs - Original client programs.
	 * @param ir - Compiler binding model.
	 * @param ev - Lean elaboration evidence.
	 */
	async install(dir,[pkg],inputs,ir,ev){const [a]=pkg.artifacts;return installDials(await realpath(process.env.LEAN_BRIDGE_RUBY),a,join(dir,a.path),inputs,ir,ev);}
});
