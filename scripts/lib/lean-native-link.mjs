/** @file Shared Linux link inputs for the native FFI and PHP runtime builds. */
import { dirname, join } from "node:path";

/**
 * Keep all of Init available to components, then let the linker pull the
 * runtime objects Init actually needs. Forcing the entire runtime into the
 * library also pulls Lean.Runtime's OpenSSL version probes into Init-only
 * packages. Reject missing symbols here, not in a downstream executable.
 *
 * @param facts - Paths reported by build-lean-native-runtime.sh.
 */
export const nativeRuntimeLinkInputs = facts => {
	const lib = join(dirname(facts.lean_include_dir), "lib");
	return [
		"-Wl,-z,defs"
		, "-Wl,--whole-archive"
		, facts.lean_init_archive
		, "-Wl,--no-whole-archive"
		, facts.native_runtime_archive
		, join(lib, "libuv.a")
	];
};
