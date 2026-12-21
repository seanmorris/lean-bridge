/**
 * Typed-array JavaScript API for the proven Lean flood-fill component.
 *
 * @file
 */

/** Load and initialize the generated package. */
import { packageLoader } from "../shared/package-loader.mjs";
const loadModule = packageLoader("./runtime/lean-flood-fill.mjs", import.meta.url);
import { pack, unpack, some } from "../shared/packed-words.mjs";

const requireArray = (value, name, length) => {
	if(!(value instanceof Uint32Array) || (length !== undefined && value.length !== length))
	{
		throw new TypeError(`${name} must be a Uint32Array${length === undefined ? "" : ` of length ${length}`}`);
	}
};

const validateGraph = ({ vertexCount, offsets, targets, allowedVertices }) => {
	if(!Number.isInteger(vertexCount) || vertexCount <= 0 || vertexCount > 0x7fff_ffff)
		throw new RangeError("vertexCount must be a positive 31-bit integer");
	requireArray(offsets, "offsets", vertexCount + 1);
	requireArray(targets, "targets");
	requireArray(allowedVertices, "allowedVertices", vertexCount);
	if(offsets[0] !== 0 || offsets[vertexCount] !== targets.length)
		throw new RangeError("CSR offsets must start at zero and end at the edge count");
	for(let vertex = 0; vertex < vertexCount; vertex++)
		if(offsets[vertex] > offsets[vertex + 1] || offsets[vertex + 1] > targets.length)
			throw new RangeError("CSR offsets must be monotone and in bounds");
	for(const target of targets)
		if(target >= vertexCount) throw new RangeError("CSR contains an out-of-range target");
};

/**
 * Return exactly the vertices reachable through enabled directed edges.
 *
 * @param request - Generic CSR reachability request.
 * @param request.vertexCount - Number of graph vertices.
 * @param request.offsets - CSR row offsets.
 * @param request.targets - CSR edge targets.
 * @param request.allowedVertices - Per-vertex zero/one eligibility flags.
 * @param request.allowedEdges - Per-edge zero/one traversal flags.
 * @param request.start - Start vertex.
 * @returns {Promise<Uint32Array>} Reachable vertex indices in ascending order.
 */
export const reachable = async ({
	vertexCount, offsets, targets, allowedVertices, allowedEdges, start
}) => {
	validateGraph({ vertexCount, offsets, targets, allowedVertices });
	requireArray(allowedEdges, "allowedEdges", targets.length);
	if(!Number.isInteger(start) || start < 0 || start >= vertexCount) throw new RangeError("start is out of range");
	const arrays = [offsets, targets, allowedVertices, allowedEdges].map(pack);
	const api = await loadModule();
	return unpack(some(api.reach(start, ...arrays)));
};

/**
 * Compute the least stable reachability/capability closure.
 *
 * @param request - Generic gated CSR request.
 * @param request.vertexCount - Number of graph vertices.
 * @param request.offsets - CSR row offsets.
 * @param request.targets - CSR edge targets.
 * @param request.allowedVertices - Per-vertex zero/one eligibility flags.
 * @param request.requirements - Required capability per edge; capabilityCount means unrestricted.
 * @param request.grants - Granted capability per vertex; capabilityCount means no grant.
 * @param request.initialCapabilities - Initially available capability identifiers.
 * @param request.capabilityCount - Number of valid capabilities.
 * @param request.start - Start vertex.
 * @returns {Promise<{vertices: Uint32Array, capabilities: Uint32Array}>} The least stable closure.
 */
export const reachableWithCapabilities = async ({
	vertexCount, offsets, targets, allowedVertices, requirements, grants
	, initialCapabilities, capabilityCount, start
}) => {
	const solve = await prepareCapabilityClosure({
		vertexCount, offsets, targets, allowedVertices, requirements, grants
		, initialCapabilities, capabilityCount, start
	});
	try
	{ return solve(); }
	finally
	{ solve.dispose(); }
};

/**
 * Prepare an immutable gated graph once for repeated certified closures.
 *
 * @param request - Generic gated CSR request.
 * @returns {Promise<() => {vertices: Uint32Array, capabilities: Uint32Array}>} Prepared solver.
 */
export const prepareCapabilityClosure = async request => {
	const {
		vertexCount, offsets, targets, allowedVertices, requirements, grants
		, initialCapabilities, capabilityCount, start
	} = request;
	validateGraph({ vertexCount, offsets, targets, allowedVertices });
	requireArray(requirements, "requirements", targets.length);
	requireArray(grants, "grants", vertexCount);
	requireArray(initialCapabilities, "initialCapabilities");
	if(!Number.isInteger(capabilityCount) || capabilityCount < 0 || capabilityCount > 0x7fff_ffff)
		throw new RangeError("capabilityCount is invalid");
	if(!Number.isInteger(start) || start < 0 || start >= vertexCount) throw new RangeError("start is out of range");
	const arrays = [offsets, targets, allowedVertices, requirements, grants, initialCapabilities].map(pack);
	const api = await loadModule();
	const problem = some(api.prepare(start, capabilityCount, ...arrays));
	const solve = () => {
		if(problem.disposed) throw new Error("Prepared flood-fill graph has been disposed");
		const output = unpack(api.closure(problem));
		const length = output.length;
		if(length === 0) return { vertices: new Uint32Array(), capabilities: new Uint32Array() };
		const vertexLength = output[0];
		if(vertexLength + 1 > length) throw new Error("Lean capability result is malformed");
		return {
			vertices: Uint32Array.from(output.subarray(1, vertexLength + 1))
			, capabilities: Uint32Array.from(output.subarray(vertexLength + 1))
		};
	};
	solve.dispose = () => problem.dispose();
	return solve;
};

/** Resolve after the compiled Lean runtime is initialized. */
export const ready = loadModule;
