/** @file Bind the two CPython builds per ABI to verified ordinary, reviewed and peer wheels. */
import assert from "node:assert/strict";
const trees={
	ordinary: "d3c4a4ea154ceef913d934e56960486bb33d7a68ce26459103af830e5295ae38"
	, reviewed: "b06b4c2c438f5d67279db4006c9e0e75def1855883cc279483b396298393ddb2"
	, peer: "7b8465cc326a9e98995e3f2e75e9c267c59d946989863556e5cb45529992f312"
};
/**
 * Verify the isolated Python worker builds and their retained captures.
 *
 * @param captures - Build captures from the isolated compiler runs.
 */
export function checkPythonWorkerBuilds(captures)
{
	const outputs=new Set(),authors=new Set(),routes=["ordinary","reviewed","peer"];
	assert.deepEqual(captures.map(c=>[c.floor,c.pass]),["311","312"].flatMap(f=>["first","second"].map(p=>[f,p])));
	for(const {floor,builds,releases} of captures)
	{
		assert.deepEqual(builds.map(b=>b.route),routes);assert.deepEqual(Object.keys(releases).sort(),[...routes].sort());
		const localAuthors=new Set();for(const b of builds)
		{
			const p=releases[b.route];
			assert.deepEqual([b.tree,b.cache,b.targets,p.tag],[trees[b.route],{policy: "off",directory: null},["pypi"],"cp"+floor+"-cp"+floor+"-linux_x86_64"]);
			assert.deepEqual([b.tree,b.receipt,b.binding,b.runtime,b.packs],[p.source,p.receipt,p.binding,p.runtime,{component: p.wheel.sha256,runtime: p.broker.sha256}]);
			assert.match(b.author,/^[a-f0-9]{64}$/u);assert.match(b.output,/^[a-f0-9]{64}$/u);
			assert.ok(!outputs.has(b.output)&&!authors.has(b.author));outputs.add(b.output);localAuthors.add(b.author);
		}
		// The stock test switches the primary author's contract from ordinary to reviewed in place.
		// Each pass and interpreter must nevertheless start with an entirely new author and output tree.
		assert.equal(builds[0].author,builds[1].author);assert.equal(localAuthors.size,2);
		for(const author of localAuthors)authors.add(author);
	}
	assert.deepEqual([outputs.size,authors.size,new Set([...outputs,...authors]).size],[12,8,20]);
}
