/** Nonempty string or nonnegative safe integer. IDs are never coerced. */
export type NodeId = string | number;

export interface DependencyResult<Id extends NodeId> {
	/** An order covers every node once. A cycle closes from its last node to its first. */
	kind: "order" | "cycle";
	vertices: Id[];
	/** Exactly the groups whose members can all reach one another. */
	components: Id[][];
	/** Nontrivial components and singleton components with a self-loop. */
	cyclicComponents: Id[][];
}

/** Analyze a resolved graph. Each edge points from a prerequisite to its dependent. */
export function analyzeDependencies<const Id extends NodeId>(graph: {
	nodes: readonly Id[];
	edges: readonly (readonly [NoInfer<Id>, NoInfer<Id>])[];
}): Promise<DependencyResult<Id>>;
