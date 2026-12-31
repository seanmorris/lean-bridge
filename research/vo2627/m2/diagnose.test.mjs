/**
 * Check the compiler and graph against the compatibility baseline.
 *
 * @file
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { diagnose, digest, canonical, compareEvidence, approvedInputs } from './diagnose.mjs';
const dir = import.meta.dirname;
const load = file => JSON.parse(readFileSync(join(dir, file)));
const facts = load('evidence/compiler.json');
const g = diagnose(facts);
const row = (name, graph = g) => graph.outcomes.find(r => r.path === name);
const site = (name, graph = g) => graph.checks.find(r => r.site === name);
const input = name => site(name + '.parameters[0]');
const node = id => g.nodes.find(n => n.id === id);
const head = id => node(id).key.origin.declaration;
const members = id => g.components.find(c => c.includes(id)).map(head).sort();
const resolve = (name, i = 0) => node(site(name + '.parameters[' + i + ']').id);
const sha = path => digest(readFileSync(join(dir, path)));
const paths = new Set(g.checks.map(s => s.site));
const named = (facts, path) => facts.declarations.find(row => row.path === path).ok;
const expectAt = (fn, expr) => assert.throws(fn, e => typeof e.code === 'string' && expr.test(e.path));
test('source and compiler identity match the legacy evidence', () => {
	const pins = load('../m1/v1/control/pins.json'), inputs = load('evidence/inputs.json');
	assert.equal(pins.base, inputs.reference);
	assert.equal(pins.leanCompilerSha256, inputs.compiler);
	assert.equal(inputs.facts, sha('evidence/compiler.json'));
	for(const [name, value] of Object.entries(inputs.sources))
		assert.equal(value, sha((name === 'Corpus.lean' ? '../../vo2662/' : '') + name));
	assert.equal(inputs.sources['Portable.lean'], pins.sources['integrations/dictionaries/Portable.lean']);
	assert.ok(inputs.diagnostic.includes('invalid occurrence of datatype'));
	assert.equal(g.scope, 'diagnostic');
	assert.deepEqual(g, load('evidence/diagnostic.json'));
});
test('23 baseline declarations are retained with explicit outcomes for all 41 probes', () => {
	const corpus = g.outcomes.filter(r => r.path.startsWith('Probe.'));
	assert.equal(corpus.length, 23);
	for(const profile of ['native-library-v1', 'component-scalars-v1'])
	{
		const old = load('../../vo2662/evidence/' + profile + '-results.json');
		assert.deepEqual(corpus.map(c => c.path).sort(), old.map(c => c.identity).sort());
		const issued = load('../m1/v1/corpus/' + profile + '-ordinary.v3.json');
		for(const d of issued.declarations)
		{
			const path = d.source.declaration;
			assert.equal(row(path).status, 'valid');
			for(const [i, p] of d.parameters.entries())
			{
				const bound = site(path + '.parameters[' + i + ']');
				if(bound.alias)
					assert.equal('lean:' + bound.alias, p.type.id);
			}
		}
		const checked = issued.declarations.find(d => d.name === 'checked');
		assert.equal(input('Probe.checked').selected, checked.source.extensions['lean-lang.org/refinements'].parameters[0].constructor);
	}
	assert.equal(corpus.filter(c => c.status === 'valid').length, 18);
	assert.equal(g.outcomes.length, 41);
	assert.equal(paths.size, g.checks.length);
	const actual = g.outcomes.filter(r => r.status === 'refused');
	assert.deepEqual(actual.map(c => c.path).sort(), [
		'Probe.ambiguous'
		, 'Probe.hidden'
		, 'Probe.unchecked'
		, 'Probe.nestedChecked'
		, 'Probe.indexed'
		, 'Cases.computed'
		, 'Cases.substituted'
		, 'Cases.hiddenResource'
		, 'Cases.hiddenCallback'
		, 'Cases.sibling'
		, 'Cases.hiddenChecked'
		, 'Cases.openType'
		, 'Cases.concealed'
		, 'Cases.oversized'
		, 'Cases.proofArgument'
	].sort());
	for(const entry of actual)
	{
		assert.ok(entry.problems.length);
		for(const p of entry.problems)
			assert.ok(p.path.startsWith(entry.path + '.'), p.path);
	}
	assert.equal(g.controls.length, 8);
	for(const c of g.controls)
		assert.ok(c.path.startsWith('Controls.') && c.detail);
});
test('alias IDs remain separate while repeated applications reuse full keys', () => {
	const a = input('Probe.first'), b = input('Probe.second');
	assert.equal(a.alias, 'Probe.A');
	assert.equal(b.alias, 'Probe.B');
	assert.equal(a.id, b.id);
	assert.equal(a.id, input('Probe.bare').id);
	assert.equal(input('Probe.bare').alias, null);
	assert.equal(input('Probe.repeated').id, a.id);
	assert.equal(site('Probe.repeated.parameters[1]').id, a.id);
	const both = node(site('Probe.repeated.result').id);
	assert.deepEqual(both.edges.filter(e => e.kind === 'storage').map(e => e.to), [a.id, a.id]);
	assert.equal(resolve('Cases.nestedBox').edges.find(e => e.kind === 'storage').to, a.id);
	assert.equal(g.nodes.length, new Set(g.nodes.map(n => canonical(n.key))).size);
	for(const n of g.nodes)
		assert.equal(digest(canonical(n.key)), n.id);
	expectAt(() => diagnose(facts, approvedInputs, () => 'same'), /nodes\[\d+\]/);
});
test('an interned pair retains each use’s separate argument aliases', () => {
	const first = input('Cases.swapAliases'), second = site('Cases.swapAliases.parameters[1]');
	assert.equal(first.id, second.id);
	assert.deepEqual(first.arguments.map(a => a.alias), ['Probe.A', 'Probe.B']);
	assert.deepEqual(second.arguments.map(a => a.alias), ['Probe.B', 'Probe.A']);
	assert.deepEqual(site('Cases.swapAliases.result').arguments.map(a => a.alias), ['Probe.B', 'Probe.A']);
	assert.ok([...first.arguments, ...second.arguments].every(a => a.id === input('Probe.first').id));
});
test('closed arguments, qualified declarations and instance evidence distinguish keys', () => {
	const nat = input('Probe.natChain'), text = input('Probe.textChain');
	assert.equal(nat.id, input('Probe.directChain').id);
	assert.notEqual(nat.id, text.id);
	for(const root of [nat, text])
		assert.deepEqual(members(root.id), ['Option', 'Probe.Chain']);
	assert.notEqual(input('Probe.Nested.nested').id, input('Probe.tree').id);
	const [a, b] = ['Cases.width3', 'Cases.width4'].map(n => resolve(n).key);
	assert.deepEqual(a.arguments.map(k => k.kind), ['nat', 'type']);
	assert.equal(a.arguments[0].value, '3');
	assert.equal(b.arguments[0].value, '4');
	assert.notEqual(resolve('Cases.ordered').id, resolve('Cases.ordered', 1).id);
	const std = resolve('Cases.standard').key;
	assert.deepEqual(std.arguments.map(k => k.kind), ['type', 'instance']);
	assert.equal(std.arguments[1].term.origin.declaration, 'Std.PreorderPackage.toBEq');
	assert.match(row('Cases.substituted').problems[0].detail, /unauthorized instance/);
	assert.match(row('Cases.proofArgument').problems[0].path, /arguments\[1\]$/);
	assert.ok(g.controls.find(c => c.path === 'Controls.growth').detail.includes('parameter change'));
});
test('nested containers and both mutual groups close by reference', () => {
	for(const [path, expected] of Object.entries({
		'Probe.outline': ['Array', 'Probe.Children', 'Probe.Outline']
		, 'Probe.Nested.nested': ['Array', 'LeanBridge.Dictionary.Entries', 'Probe.Nested.Tree', 'Prod']
		, 'Probe.both': ['Option', 'Option', 'Probe.Even', 'Probe.Odd']
		, 'Probe.left': ['Option', 'Option', 'Probe.Left', 'Probe.Right']
		, 'Probe.right': ['Option', 'Option', 'Probe.Left', 'Probe.Right']
		, 'Probe.inherited': ['Option', 'Probe.Child']
	}))
		assert.deepEqual(members(input(path).id), expected);
	const entries = resolve('Probe.entries');
	assert.equal(entries.key.origin.module, 'Portable');
	assert.equal(entries.key.origin.package, 'lean-bridge-dictionaries');
	assert.equal(entries.edges.find(e => e.kind === 'storage').projection, 'LeanBridge.Dictionary.Entries.pairs');
	assert.equal(input('Probe.inherited').parents[0].alias, 'Probe.NatParent');
	assert.equal(head(input('Probe.inherited').parents[0].id), 'Probe.Parent');
	assert.match(row('Probe.ambiguous').problems[0].detail, /Probe.A, Probe.B/);
});
test('storage, phantom provenance and forbidden siblings are different facts', () => {
	const tree = input('Probe.tree').id;
	for(const path of ['Probe.box', 'Probe.phantom'])
	{
		const n = resolve(path);
		assert.equal(n.edges.find(e => e.kind === 'provenance').to, tree);
		const storage = n.edges.filter(e => e.kind === 'storage');
		assert.equal(storage.length, 1);
		assert.equal(head(storage[0].to), path === 'Probe.box' ? 'Probe.Tree' : 'Nat');
	}
	for(const [name, flag] of [
		['Probe.hidden', 'refinement'], ['Cases.hiddenResource', 'resource']
		, ['Cases.hiddenCallback', 'callback']
		, ['Cases.hiddenChecked', 'checked']]) {
		assert.deepEqual(input(name).required, [flag]);
		assert.match(input(name).problems[0].path, /arguments\[0\]/);
		}
	assert.match(input('Cases.sibling').problems[0].path, /mk.invalid$/);
	const backedge = resolve('Cases.sibling').edges[0].to;
	assert.deepEqual(g.obligations.find(o => o.id === backedge).flags, ['refinement']);
});
test('constructor checks are bound to a single input, including repeated uses', () => {
	const t = resolve('Probe.checked');
	assert.deepEqual(t.erased, [{ field: 'positive', position: 2, predicate: '0 < count', projection: 'Probe.Checked.positive' }]);
	assert.deepEqual(t.edges.filter(e => e.kind === 'storage').map(e => e.projection), ['Probe.Checked.item', 'Probe.Checked.count']);
	assert.equal(input('Probe.unchecked').id, t.id);
	assert.equal(row('Probe.unchecked').status, 'refused');
	assert.equal(row('Probe.nestedChecked').status, 'refused');
	assert.equal(row('Cases.resultOnly').status, 'valid');
	const edit = { ...approvedInputs };
	delete edit['Cases.twice.parameters[1]'];
	edit['Probe.checked.parameters[0]'] = 'Cases.badChoice';
	edit['Probe.box.parameters[0]'] = 'Probe.accept';
	const next = diagnose(facts, edit);
	assert.equal(row('Cases.twice', next).problems[0].path, 'Cases.twice.parameters[1]');
	assert.equal(row('Probe.checked', next).problems[0].code, 'constructor');
	assert.equal(row('Probe.box', next).problems[0].code, 'misplaced');
	expectAt(() => diagnose(facts, { 'Probe.checked.result': 'Probe.accept' }), /checked.result/);
});
test('changed package, module, projection, arguments, proof, parent or constructor evidence fails closed', () => {
	const mutations = [
		f => named(f, 'Probe.first').nodes[0].key.origin.package = 'other'
		, f => named(f, 'Probe.first').nodes[0].key.origin.module = 'Wrong'
		, f => named(f, 'Probe.first').nodes[0].key.universes.push(3)
		, f => named(f, 'Probe.box').nodes[0].edges[1].projection = 'Probe.Phantom.count'
		, f => named(f, 'Probe.phantom').nodes[0].key.arguments.pop()
		, f => named(f, 'Probe.checked').nodes[0].erased.pop()
		, f => named(f, 'Probe.inherited').nodes[0].edges[1].choices[0] = 'Probe.A'
		, f => named(f, 'Probe.first').nodes[0].constructors[0] = 'Probe.Phantom.mk'
		, f => f.constructor.source.declaration = 'Cases.badChoice'
		, f => named(f, 'Cases.standard').nodes[0].key.arguments[1].term.origin.declaration = 'Cases.custom'
	];
	compareEvidence(facts, structuredClone(facts));
	for(const mutate of mutations)
	{
		const copy = structuredClone(facts);
		mutate(copy);
		expectAt(() => compareEvidence(facts, copy), /^compiler\./);
	}
});
test('graph identity and obligations survive declaration order changes', () => {
	const reversed = diagnose({ ...facts, declarations: facts.declarations.toReversed() });
	for(const part of ['nodes', 'components', 'obligations', 'aliases'])
		assert.deepEqual(reversed[part], g[part]);
	const copy = structuredClone(facts);
	const entry = named(copy, 'Probe.first');
	entry.nodes[0].edges[1].projection = 'different';
	expectAt(() => diagnose(copy), /nodes\[0\]/);
});
