/** @file Measure the two compiler binaries in the same immutable image used for offline SDK consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
export const stockNativeCompilers={c: {command: "/usr/bin/cc",sha256: "1b99826121ae6682a634e5efe09bd3e3df58ce58e0b28f849114ab5b89139c26",version: "13.3.0"}
	, cpp: {command: "/usr/bin/c++",sha256: "1353e9bdd29a7295c7226bf6c63abccce056d8cac31f112e5cdbecc3f28c2769",version: "13.3.0"}};
/**
 * Record the compiler identities used to build downstream native applications.
 */
export function measureStockNativeCompilers()
{
	assert.equal(process.env.LEAN_BRIDGE_NATIVE_REPLAY_IMAGE,nativeUnitImage);const compilers={};
	for(const [h,{command}] of Object.entries(stockNativeCompilers))
	{
		const [version,line]=execFileSync("docker",[
			"run"
			, "--rm"
			, "--pull=never"
			, "--network=none"
			, "--read-only"
			, "--cpus=1"
			, "--memory=128m"
			, "--entrypoint"
			, "/bin/sh"
			, nativeUnitImage

			, "-ec"
			, '"$1" -dumpfullversion; sha256sum "$1"'
			, "_"
			, command],{encoding: "utf8",timeout: 30000}).trimEnd().split("\n");
		const [sha256,path]=line.split("  ");assert.equal(path,command);compilers[h]={command,version,sha256};
	}assert.deepEqual(compilers,stockNativeCompilers);return compilers;
}
