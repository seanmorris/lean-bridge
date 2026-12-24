/**
 * Reader-facing wording for each demo: what it applies to, what the demo's
 * application does, what it asks Lean for, and what Lean proves about the answer.
 *
 * @file
 */

/** Gallery sections in display order. */
export const demoGroups = Object.freeze([
	'Business rules'
	, 'Graphs and routing'
	, 'Systems'
	, 'Text and sequences'
	, 'Geometry and simulation'
]);

/**
 * Wording keyed by manifest slug. `application` and `lean` complete the
 * sentences "In the application: …" and "In Lean: …".
 */
export const demoPresentation = Object.freeze({
	'lean-discount': {
		algorithm: 'Proportional allocation'
		, scenario: 'Discounts and partial refunds'
		, group: 'Business rules'
		, guarantee: 'The discount adds up exactly. A return can never refund more than the customer paid for the item.'
		, application: 'Records the order and how many units have already been returned.'
		, lean: 'Splits the coupon, checks the allocation, and calculates the refund due for each new return count.'
	}
	, 'lean-policy': {
		algorithm: 'Role inheritance'
		, scenario: 'Role permissions'
		, group: 'Business rules'
		, guarantee: 'A denial overrides every grant, even when the user inherits the denial through a cycle.'
		, application: 'Identifies the user, supplies the roles and rules, and enforces the decision.'
		, lean: 'Finds every inherited role and lists the grants and denials for the requested action.'
	}
	, 'lean-dijkstra': {
		algorithm: 'Dijkstra shortest path'
		, scenario: 'Routes on a grid'
		, group: 'Graphs and routing'
		, guarantee: 'Every route returned is a shortest path. No other walk between the same two cells costs less.'
		, application: 'Turns the grid you paint into a sparse weighted graph.'
		, lean: 'Finds the route, then checks its cost and distance labels before returning it.'
	}
	, 'lean-a-star': {
		algorithm: 'A* heuristic search'
		, scenario: 'Routes over terrain'
		, group: 'Graphs and routing'
		, guarantee: 'With a consistent estimate, A* returns a route of the lowest total cost.'
		, application: 'Turns the painted terrain costs into graph edges.'
		, lean: 'Runs both searches: A* with the distance estimate and Dijkstra without it.'
	}
	, 'lean-flood-fill': {
		algorithm: 'Flood fill with keys'
		, scenario: 'Rooms, keys, and locked doors'
		, group: 'Graphs and routing'
		, guarantee: 'The final key set is stable, and every other stable set that includes the starting keys contains it.'
		, application: 'Draws the rooms and turns them into a directed graph.'
		, lean: 'Works out which rooms can be reached and which keys can be collected.'
	}
	, 'lean-union-find': {
		algorithm: 'Union-find percolation'
		, scenario: 'Water through a porous sample'
		, group: 'Graphs and routing'
		, guarantee: 'Two pores share a class only when a path of open links joins them, and every link stays inside one class.'
		, application: 'Draws the sample and chooses the order in which pores open.'
		, lean: 'Groups the connected pores from the pairs it receives.'
	}
	, 'lean-topological-sort': {
		algorithm: 'Topological sort'
		, scenario: 'Build order'
		, group: 'Graphs and routing'
		, guarantee: 'The result is a schedule with every task once and every dependency first, or a real cycle from the input.'
		, application: 'Provides the build-graph editor.'
		, lean: 'Returns a legal build order, or the dependency cycle that prevents one.'
	}
	, 'lean-tarjan': {
		algorithm: 'Tarjan strongly connected components'
		, scenario: 'Module dependency loops'
		, group: 'Graphs and routing'
		, guarantee: 'Two modules share a group exactly when each can reach the other.'
		, application: 'Supplies module names, card positions, and the collapsed view.'
		, lean: 'Finds the groups in the directed graph it receives.'
	}
	, 'lean-dinic': {
		algorithm: 'Maximum flow and minimum cut'
		, scenario: 'Network capacity planning'
		, group: 'Graphs and routing'
		, guarantee: 'The flow respects every capacity and equals the capacity of the returned cut, so no larger flow exists.'
		, application: 'Provides the network editor and the packet animation.'
		, lean: 'Computes the flow on every link, the total, and the cut.'
	}
	, 'lean-matching': {
		algorithm: 'Hopcroft–Karp matching'
		, scenario: 'Airport gate assignment'
		, group: 'Graphs and routing'
		, guarantee: 'Results contain compatible, disjoint pairs and a vertex cover of the same size, so no larger matching exists.'
		, application: 'Builds the graph of compatible gates. A separate JavaScript scheduler can propose an assignment and a cover.'
		, lean: 'Checks the proposed pairs and cover against the original graph, or searches for an assignment itself.'
	}
	, 'lean-token-bucket': {
		algorithm: 'Token-bucket rate limiter'
		, scenario: 'API rate limiting'
		, group: 'Systems'
		, guarantee: 'A request cannot spend tokens the bucket does not hold, and a refill never passes capacity.'
		, application: 'Shows 1,000 credits as one token and one tick as one millisecond.'
		, lean: 'Keeps the balance and decides every request, in integer credits and timestamps.'
	}
	, 'lean-backoff': {
		algorithm: 'Exponential backoff with jitter'
		, scenario: 'Retries after an outage'
		, group: 'Systems'
		, guarantee: 'The retry ceiling grows until it reaches the cap, and every jittered delay is positive and within it.'
		, application: 'Simulates the clients, the outage, and the service capacity. No real requests are made.'
		, lean: 'Returns each retry ceiling and each jittered delay.'
	}
	, 'lean-lru-cache': {
		algorithm: 'LRU cache'
		, scenario: 'A bounded asset cache'
		, group: 'Systems'
		, guarantee: 'Entries never exceed capacity, a hit moves its entry to the front, and a full cache evicts the least recently used entry.'
		, application: 'Supplies the resource names and the request timeline.'
		, lean: 'Decides every hit, miss, and eviction.'
	}
	, 'lean-rendezvous': {
		algorithm: 'Rendezvous hashing'
		, scenario: 'Files across storage drives'
		, group: 'Systems'
		, guarantee: 'Only files on a removed drive change owners, and adding a drive can only move files to that drive.'
		, application: 'Shows the image tiles and computes the modulo placement for comparison.'
		, lean: 'Scores every file against every drive and names each owner.'
	}
	, 'lean-ring': {
		algorithm: 'Ring buffer'
		, scenario: 'Rewinding a simulation'
		, group: 'Systems'
		, guarantee: 'The buffer keeps the newest frame and shifts each older frame by one age until it is full.'
		, application: 'Runs the physics and draws the scene.'
		, lean: 'Stores the recorded frames and returns the one you scrub to.'
	}
	, 'lean-aho-corasick': {
		algorithm: 'Aho–Corasick multi-pattern search'
		, scenario: 'Log and signature scanning'
		, group: 'Text and sequences'
		, guarantee: 'Every reported match is a real occurrence and every occurrence is reported, including overlaps and duplicate patterns.'
		, application: 'Provides the text editor and the highlighting.'
		, lean: 'Receives a pattern table and a byte sequence and returns every match.'
	}
	, 'lean-myers': {
		algorithm: 'Myers shortest edit script'
		, scenario: 'Text and code diffs'
		, group: 'Text and sequences'
		, guarantee: 'Replaying the script produces the target, and no script of insertions and deletions is shorter.'
		, application: 'Splits the text into lines or characters and gives each distinct token a number.'
		, lean: 'Compares the two number sequences and returns the edit script.'
	}
	, 'lean-yaml': {
		algorithm: 'YAML parsing with L4YAML'
		, scenario: 'Configuration files'
		, group: 'Text and sequences'
		, guarantee: 'Upstream proves that parsing the canonical emitter’s text gives back one document with the same scalar text, item order, and structure. This package does not compile that proof.'
		, application: 'Sends the text you type to the package in a worker and draws the values, the text, or the error it returns.'
		, lean: 'Checks the document against fixed size limits, parses it with L4YAML, and returns typed values, block YAML, or canonical YAML.'
	}
	, 'lean-sweep-and-prune': {
		algorithm: 'Sweep-and-prune collision pairs'
		, scenario: 'Collision detection'
		, group: 'Geometry and simulation'
		, guarantee: 'Every overlapping pair of boxes is reported exactly once.'
		, application: 'Moves the boxes, rounds each frame to integer coordinates, and draws the links.'
		, lean: 'Returns the candidate pairs on the chosen axis and the pairs that overlap on every axis.'
	}
	, 'lean-voxel': {
		algorithm: 'Amanatides–Woo voxel traversal'
		, scenario: 'A beam through a voxel grid'
		, group: 'Geometry and simulation'
		, guarantee: 'For center-to-center rays, the visit times include every axis crossing in order.'
		, application: 'Provides the grid editor and the fixed-step sampler shown for comparison.'
		, lean: 'Returns the exact list of cells the segment crosses.'
	}
	, 'lean-life': {
		algorithm: 'Conway’s Game of Life'
		, scenario: 'Cellular automata'
		, group: 'Geometry and simulation'
		, guarantee: 'Every cell follows the birth and survival rules using only the previous generation.'
		, application: 'Lets you draw cells, inspect neighbors, and control playback.'
		, lean: 'Computes the whole next generation from one snapshot of the board.'
	}
	, 'lean-tutte': {
		algorithm: 'Tutte’s squared rectangles'
		, scenario: 'A tiling checked as a circuit'
		, group: 'Geometry and simulation'
		, guarantee: 'Lean checks every unit cell of the tiling, each wire’s voltage drop, and each junction’s current balance.'
		, application: 'Rebuilds each rectangle from its catalog code and draws it beside its wire diagram.'
		, lean: 'Checks the tiling and the electrical balances. The badges and junction totals come from its report.'
	}
});

const wordingFields = ['algorithm', 'scenario', 'group', 'guarantee', 'application', 'lean'];

/**
 * Return a demo's wording, or throw when any part of it is missing, so a demo
 * with incomplete wording cannot be published.
 *
 * @param slug - Manifest slug of the demo.
 * @param table - Wording by slug; the published table unless a test supplies one.
 */
export function wordingFor(slug, table = demoPresentation)
{
	const wording = table[slug];
	if(!wording) throw new Error('No presentation wording for ' + slug);
	for(const field of wordingFields)
	{
		if(typeof wording[field] !== 'string' || !wording[field]) throw new Error(`No ${field} wording for ${slug}`);
	}
	if(!demoGroups.includes(wording.group)) throw new Error(`Unknown group for ${slug}: ${wording.group}`);
	return wording;
}

/** Demos shown on the home page, in order. */
export const featuredDemos = Object.freeze([
	'lean-discount'
	, 'lean-matching'
	, 'lean-myers'
	, 'lean-ring'
	, 'lean-dijkstra'
	, 'lean-voxel'
]);
