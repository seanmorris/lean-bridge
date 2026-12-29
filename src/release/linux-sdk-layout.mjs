/** @file Link metadata for GNU/Linux SDKs deployed with sibling bin/ and lib/ directories. */
const name = "lean-bridge-bin-layout.rsp";

// Read by the compiler driver at link time. Inlining $ORIGIN in the discovery
// flags lets a CMake generator or the shell expand/escape it a second time.
export const sdkLayoutFile = `lib/${name}`;
export const sdkLayoutContents = "-Wl,-rpath,$ORIGIN/../lib\n";
export const sdkPkgConfigOption = `@\${libdir}/${name}`;
/**
 * Attach the same driver option to consumers of an imported CMake target.
 *
 * @param {string} prefix - Literal prefix variable used by the generated CMake config.
 */
export const sdkCmakeLinkProperty = prefix => `INTERFACE_LINK_OPTIONS "@${prefix}/${sdkLayoutFile}"`;
