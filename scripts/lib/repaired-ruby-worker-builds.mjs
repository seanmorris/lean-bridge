/** @file Bind the six actual original Ruby build invocations to their exact gem and embedded runtime. */
import assert from "node:assert/strict";
import {rubyWorkerRoutes} from "./candidate-ruby-worker-evidence.mjs";
/**
 * Match the Ruby worker builds to the published gems.
 *
 * @param captures - Build captures from the isolated compiler runs.
 * @param releases - Published packages for the selected author routes.
 */
export function checkRubyWorkerBuilds(captures,releases)
{
	assert.deepEqual(captures.map(p=>p.pass),["first","second"]);const roots=new Set();
	for(const {builds} of captures)
	{
		assert.deepEqual(builds.map(b=>b.route),rubyWorkerRoutes);
		for(const b of builds)
		{
			const r=releases[b.route];assert.deepEqual([b.tree,b.receipt,b.binding,b.runtime,b.gem],[r.source,r.receiptSha256,r.bindingIr,r.runtime,r.archive.sha256]);
			assert.deepEqual([b.targets,b.cache],[["rubygems"],{policy: "off",directory: null}]);
			for(const k of ["output","author"])assert.match(b[k],/^[0-9a-f]{64}$/u);
		}
		assert.equal(builds[0].author,builds[1].author);
		// The fixture switches its primary project to reviewed mode in place, then uses a separate peer.
		for(const p of [builds[0].author,builds[2].author,...builds.map(b=>b.output)])
		{assert.ok(!roots.has(p));roots.add(p);}
	}
	assert.equal(roots.size,10);
}
