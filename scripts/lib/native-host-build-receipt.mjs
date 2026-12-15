/** @file Capture the SDK actually emitted by a C/C++ host build, not just a producer assertion. */
import assert from "node:assert/strict";
import {join} from "node:path";
import {packageSetReceiptName,readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";

/**
 * Collect the native release receipt for the requested host.
 *
 * @param built - Output from the completed package build.
 * @param host - Downstream language or runtime profile.
 */
export async function captureNativeHostReceipt(built,host)
{
	assert.ok(["c","cpp"].includes(host));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(built.output,packageSetReceiptName)});
	assert.deepEqual(built.packages,receipt.packages);
	assert.deepEqual(built.targets,[host]);
	assert.equal(receipt.packages.length,1);
	const [pkg]=receipt.packages;
	assert.deepEqual([pkg.target,pkg.ecosystem,pkg.role,pkg.profile,pkg.artifacts.length],
		[host,host,"component","native-"+host+"-host-v1",1]);
	assert.deepEqual(receipt.profiles,[{id: pkg.profile,runtimeIdentity: pkg.runtimeIdentity,bindingIrSha256: built.bindingIrSha256}]);
	return {archive: pkg.artifacts[0].sha256,receipt: result.receiptSha256};
}
