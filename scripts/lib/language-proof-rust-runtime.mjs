/** @file Execute the standalone Cargo output in stock Ubuntu, without bind mounts or a compiler. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {open} from "node:fs/promises";
import {basename,dirname} from "node:path";
export const languageProofRustImage="sha256:c847a562cd51fccc7a4a756c7afe6fba01e5249a7c8d611e7501137f4bcbb7bd";
const run='umask 077; mkdir "/tmp/$1"; cd "/tmp/$1"; cat > "$2"; printf "%s  %s\n" "$3" "$2" | sha256sum -c --status; chmod 500 "$2"; exec /usr/bin/env -i PATH=/no-publisher-tools LEAN_NUM_THREADS=1 TMPDIR="$PWD" "./$2"';
/**
 * Execute the compiled Rust proof-erasure client in its deployment directory.
 *
 * @param exe - Path to the compiled program.
 * @param where - Application directory for this execution.
 */
export async function runLanguageProofRust(exe,where)
{
	const place=basename(where),program=basename(exe);assert.equal(dirname(exe),where);
	assert.ok(["bin","relocated"].includes(place)&&["consumer","bounds"].includes(program));
	const digest=execFileSync("sha256sum",["--",exe],{encoding: "utf8"}).slice(0,64);assert.match(digest,/^[0-9a-f]{64}$/u);
	const fd=await open(exe,"r");
	try
	{
		const r=spawnSync("docker",[
			"run"
			, "--rm"
			, "--pull=never"
			, "--network=none"
			, "--read-only"
			, "--cap-drop=ALL"
			, "--security-opt=no-new-privileges"

			, "--cpus=1"
			, "--cpu-shares=64"
			, "--memory=1g"
			, "--pids-limit=64"
			, "--tmpfs"
			, "/tmp:rw,exec,size=640m"
			, "-i"
			, "--entrypoint"
			, "/bin/sh"
			, languageProofRustImage
			, "-ec"
			, run
			, "stock-rust"
			, place
			, program
			, digest],
		{encoding: "utf8",timeout: 180000,maxBuffer: 1<<20,stdio: [fd.fd,"pipe","pipe"]});
		if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr);
		return {stdout: r.stdout,stderr: r.stderr};
	}finally
	{await fd.close();}
}
