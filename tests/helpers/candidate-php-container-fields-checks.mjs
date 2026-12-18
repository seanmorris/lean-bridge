/** @file A packet, and not a neighboring direct call, must expose and preserve each claimed field. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {phpContainerClient,phpContainerMembers,phpContainerRequest} from "../../scripts/lib/candidate-php-container-fields.mjs";
import {phpVariantReviewedIr} from "./php-variant-fixture.mjs";
import {nativeAliasReviewedIr} from "./native-alias-fixture.mjs";
for(const [suite,file,review,wanted] of [["php-aliases","alias",nativeAliasReviewedIr,["alias/count"]],["php-variants","variant",phpVariantReviewedIr,["variant/current","list/events"]]])
test(suite+" retains the actual candidate caller in both PHP modes and compares each installed member",()=>{
	const source=readFileSync("tests/fixtures/"+file+"-consumers/php.php","utf8");
	for(const r of ["ordinary-source","reviewed-ir"])for(const mode of ["weak","strict"])
{
		const ir=review(),c=phpContainerClient(suite,mode,r);assert.equal(c,source.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict"?1:0)+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(r==="reviewed-ir"?"value":"arg")+"';"));
		assert.ok(JSON.parse(phpContainerRequest(suite,r)).signatures.length>0);
		const cells=phpContainerMembers(suite,ir,c);assert.deepEqual(cells.map(x=>x.shape+"/"+x.member),wanted);
		assert.throws(()=>phpContainerMembers(suite,ir,c.replaceAll(suite==="php-aliases"?"change_packet":"$out->value->events","unobserved")));
		for(const f of cells)
{const changed=structuredClone(ir),member=changed.types.find(t=>t.id===f.record).fields.find(x=>x.name===f.member);
			member.type=f.shape==="list"?{...member.type,constructor: "array"}:{kind: "primitive",name: "uint32"};assert.throws(()=>phpContainerMembers(suite,changed,c));}
}
});
