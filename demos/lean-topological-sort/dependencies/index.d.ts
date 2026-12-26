/** @file Describe the order and cycles in a dependency graph. */

/** Nonempty string or nonnegative safe integer. IDs are never coerced. */
export type NodeId = string | number;

/** The ordering decision and all groups of mutually reachable nodes. */
export interface DependencyResult<Id extends NodeId> {
	/** An order covers every node once. A cycle closes from its last node to its first. */
	kind: "order" | "cycle";
	/** The nodes in dependency order, or one cycle that prevents such an order. */
	vertices: Id[];
	/** Exactly the groups whose members can all reach one another. */
	components: Id[][];
	/** Nontrivial components and singleton components with a self-loop. */
	cyclicComponents: Id[][];
}

/**
 * Analyze a resolved graph.
 *
 * @param graph - The complete list of nodes and their dependencies.
 * @param graph.nodes - Unique identifiers for all nodes.
 * @param graph.edges - Pairs pointing from a prerequisite to its dependent.
 */
export function analyzeDependencies<const Id extends NodeId>(graph: {
	/** Include isolated nodes as well as the endpoints of each edge. */
	nodes: readonly Id[];
	/** Each pair lists the prerequisite first. */
	edges: readonly (readonly [NoInfer<Id>, NoInfer<Id>])[];
}): Promise<DependencyResult<Id>>;
