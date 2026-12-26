/** @file Host parameter spellings, independent of ABI slots and borrowed lifetimes. */
export const parameterNamesKey = "lean-lang.org/parameter-names";

/**
 * @typedef {{ name: string }} NamedInput
 * @typedef {{ id: string, receiver: unknown, parameters: NamedInput[],
 * source: { extensions: Record<string, unknown> } }} PublicFunction
 * @typedef {{ parameterNames?: (string | null)[] }} NamesContract
 */

/**
 * Map only live runtime slots. A null name means the compiler synthesized the binder.
 * Reports without anonymity metadata retain their original positional projection.
 *
 * @param {{parameters: {anonymous?: boolean}[], projection: {
 * parameters: NamedInput[], erasedProofs?: {sourceIndex: number}[]}}} declaration Checked, specialized Lean declaration.
 * @param {NamesContract | undefined} contract Author decisions for this exact export.
 */
export function parameterNameExtension(declaration, contract)
{
	const { parameters, projection } = declaration;
	if(!projection.parameters.length || (!contract?.parameterNames && parameters[0]?.anonymous === undefined))
		return {};
	const erased = new Set(projection.erasedProofs?.map(proof => proof.sourceIndex));
	const live = parameters.filter((_, index) => !erased.has(index));
	const names = projection.parameters.map(({ name }, index) =>
		contract?.parameterNames?.[index] ?? (live[index].anonymous ? null : name));
	return { [parameterNamesKey]: names };
}

/**
 * A checked review owns its names, even when an author deliberately chose arg0.
 * A receiver is a separate slot and has no reviewed parameter of its own.
 *
 * @param {PublicFunction} compiled Compiler declaration after type and lifetime checking.
 * @param {PublicFunction} reviewed Corresponding authored declaration.
 */
export function reviewedParameterSource(compiled, reviewed)
{
	const { source } = compiled;
	const names = source.extensions[parameterNamesKey];
	if(!names) return source;
	if(!Array.isArray(names)) throw new TypeError("Expected an ordered list of binders");
	const prefix = compiled.receiver ? [names[0]] : [];
	return { ...source, extensions: { ...source.extensions
		, [parameterNamesKey]: [...prefix, ...reviewed.parameters.map(p => p.name)] } };
}

/**
 * Project public slots using the host's identifier rules. Give named binders
 * priority over anonymous fallbacks, then assign suffixes in declaration order.
 *
 * @param {PublicFunction} declaration Binding IR declaration.
 * @param {(name: string) => string} identifier Host escaping function.
 * @returns {string[] | null} Escaped names or the legacy projection.
 */
export function publicParameterNames(declaration, identifier)
{
	const count = declaration.parameters.length + Number(Boolean(declaration.receiver));
	const names = declaration.source.extensions[parameterNamesKey];
	if(names === undefined) return null;
	if(!Array.isArray(names) || names.length !== count
		|| names.some(name => name !== null && (typeof name !== "string" || !name.length)))
		throw new TypeError("Invalid public parameter names for " + declaration.id);
	const owners = new Map(declaration.parameters.map((p, index) =>
		[p.name, index + Number(Boolean(declaration.receiver))]));
	const contract = declaration.source.extensions["lean-lang.org/export-contract"];
	const explicit = contract && typeof contract === "object" && "parameterNames" in contract
		&& Array.isArray(contract.parameterNames) ? contract.parameterNames : null;
	const used = new Set();
	const result = Array(count);
	// A renamed argument must not shadow another slot's existing selector.
	for(const priority of [0, 1, 2])
	{
		for(const [index, name] of names.entries())
		{
			if((name === null ? 2 : explicit?.[index] ? 0 : 1) !== priority) continue;
			const stem = identifier(name ?? "arg" + index);
			let candidate = stem;
			for(let next = 2; used.has(candidate) || (owners.has(candidate) && owners.get(candidate) !== index); next++)
				candidate = stem + "_" + next;
			used.add(candidate);
			result[index] = candidate;
		}
	}
	return result;
}
