/**
 * Generate public PHP wrappers and the private recursive callable engine.
 *
 * @file
 */
import { phpOverview } from "./copied-names.mjs";
import { checkedClass, withIssue } from "./checked-inputs.mjs";
import { componentStructuredClosureRefuses } from "../../abi/component-structured-callables.mjs";
import { compileCallablePhpGraphPackageModel } from './callable-graph-model.mjs';
import { phpClosurePublic } from './callables.mjs';
import { phpCallableGraphTransfers, phpCallableGraphLease, phpCallableGraphRuntime } from './callable-graph-runtime.mjs';

/**
 * Emit private descriptor constants without a runtime JSON decoder.
 *
 * @param value - Finite descriptor value.
 */
export const phpCallableLiteral = value => value === null ? 'null' : typeof value === 'boolean' || typeof value === 'number' ? String(value)
	: typeof value === 'string' ? "'" + value.replaceAll('\\', '\\\\').replaceAll("'", "\\'") + "'"
		: Array.isArray(value) ? '[' + value.map(phpCallableLiteral).join(', ') + ']'
			: '[' + Object.entries(value).map(([key, entry]) => phpCallableLiteral(key) + ' => ' + phpCallableLiteral(entry)).join(', ') + ']';

/**
 * Generate typed public functions and their bounded private FFI engine.
 *
 * @param ir - Compiler-checked Binding IR.
 */
export const generateCallablePhpGraphSources = ir => {
	const model = compileCallablePhpGraphPackageModel(ir), files = { ...model.files };
	const locations = model.descriptor.callbacks.some(cb => componentStructuredClosureRefuses(model.descriptor, cb, true));
	const copied = node => ({ type: node.index, aggregate: node.aggregate });
	const value = site => site.callback ? { callback: site.callback.index } : copied(site.node);
	const callbacks = [...model.callbacks.values()].map(cb => ({
		index: cb.index, ctype: 'lb_php_callback_' + cb.index, direction: cb.direction
		, parameters: cb.parameters.map(copied), result: copied(cb.result)
		, ...cb.direction === 'host' ? { check: model.prefix + '_callback_' + cb.key + '_validate_recovery' }
			: { call: cb.call, dispose: cb.dispose }
	}));
	const functions = model.functions.map(fn => ({ name: fn.publicName, symbol: fn.native, parameters: fn.parameters.map(value), result: value(fn.result) }));
	const definitions = [
		'uint32_t ' + model.prefix + '_graph_initialize(void);'
		, 'int ' + model.prefix + '_graph_ready(void);'
		, 'void ' + model.prefix + '_graph_retire(void);'
		, 'void ' + model.prefix + '_php_graph_clear(void *);'
		, ...locations ? ['const char *' + model.prefix + '_callable_graph_error_location(uint32_t *);'] : []
		, ...callbacks.flatMap(cb => [
			'typedef struct { uint32_t (*call)(void *, ' + Array(cb.parameters.length + 1).fill('void *').join(', ') + '); void *context;' + (cb.direction === 'host' ? ' void *recovery;' : '') + ' } ' + cb.ctype + ';'
			, ...(cb.direction === 'host' ? ['uint32_t ' + cb.check + '(const void *);'] : [
				'uint32_t ' + cb.call + '(uint64_t, ' + Array(cb.parameters.length + 1).fill('void *').join(', ') + ');'
				, 'void ' + cb.dispose + '(uint64_t);'
			])
		])
		, ...functions.map(fn => 'uint32_t ' + fn.symbol + '(' + Array(fn.parameters.length + 1).fill('void *').join(', ') + ');')
	].join('\n');
	const checked = appendPhpCallableApi(model, files, fn => phpCallableLiteral(fn.publicName));
	files['src/Internal/CallableRuntime.php'] = [
		'<?php'
		, 'declare(strict_types=1);'
		, 'namespace ' + model.namespace + '\\Internal;'
		, ''
		, "require_once __DIR__ . '/Runtime.php';"
		, "require_once __DIR__ . '/GraphNative.php';"
		, ''
		, phpCallableGraphTransfers
		, phpCallableGraphLease
		, phpCallableGraphRuntime
	].join('\n').replaceAll('GRAPH_NAMESPACE', '\\' + model.namespace);
	files['src/Internal/CallableTypes.php'] = [
		'<?php'
		, 'declare(strict_types=1);'
		, 'namespace ' + model.namespace + '\\Internal;'
		, ''
		, 'final class CallableTypes'
		, '{'
		, '    public const CATALOG = ' + phpCallableLiteral({ prefix: model.prefix, callbacks, functions, locations }) + ';'
		, '}'
		, ''
	].join('\n');
	if(Object.values(files).reduce((sum, text) => sum + Buffer.byteLength(text), 0) > 16 * 1024 * 1024) throw new TypeError('PHP callable sources exceed 16 MiB');
	return { ...model, files, definitions, checked, catalog: { prefix: model.prefix, callbacks, functions, locations } };
};

/**
 * Share named calls, PHPDoc, and input factories across PHP transports.
 *
 * @param model - Compiled callable projection.
 * @param files - Generated public sources.
 * @param key - Private dispatch key: FFI name or Zend index.
 */
export const appendPhpCallableApi = (model, files, key) => {
	const doc = site => site.callback ? site.callback.docType : site.node.docType;
	const recovery = [...model.callbacks.values()].some(callback => callback.direction === 'host') ? `
/** @template TCallback of callable
 * @template TValue
 */
final readonly class WithRecovery
{
    /** @param TCallback $function
     * @param TValue $recovery
     */
    public function __construct(public mixed $function, public mixed $recovery) {
        if (\\func_num_args() !== 2) throw new \\ArgumentCountError('WithRecovery requires a callback and typed value');
        if (!\\is_callable($function)) throw new \\TypeError('WithRecovery requires a synchronous callable');
    }
}
/** Supply a fallback that Lean can use to finish unwinding a rejected callback.
 * @template TCallback of callable
 * @template TValue
 * @param TCallback $function
 * @param TValue $recovery
 * @return WithRecovery<TCallback, TValue>
 */
function with_recovery(mixed $function, mixed $recovery): WithRecovery {
    if (\\func_num_args() !== 2) throw new \\ArgumentCountError('with_recovery requires a callback and typed value');
    return new WithRecovery($function, $recovery);
}
` : '';
	files['src/Api.php'] = withIssue(files['src/Api.php']);
	const inputDoc = site => site.callback?.direction === 'host'
		? 'WithRecovery<' + doc(site) + ', ' + site.callback.result.docType + '>' : doc(site);
	files['src/Api.php'] += '\n' + phpClosurePublic + recovery + "\nrequire_once __DIR__ . '/Internal/Native.php';\n\n" + model.functions.map(fn => [
		'/**' + phpOverview(model.ir, fn.declaration, fn.parameterNames).replace(/^(?=.)/u, '\n').trimEnd()
		, ...fn.parameters.map((site, index) => ' * @param ' + inputDoc(site) + ' $' + fn.parameterNames[index])
		, ' * @return ' + (fn.result.callback ? 'LeanClosure&' + doc(fn.result) : doc(fn.result))
		, ' */'
		, 'function ' + fn.publicName + '(' + fn.parameterNames.map(name => 'mixed $' + name).join(', ') + '): ' + (fn.result.callback ? 'LeanClosure' : fn.result.node.publicType) + ' {'
		, '    if (\\func_num_args() !== ' + fn.parameters.length + ") throw new \\ArgumentCountError('" + fn.publicName + ' requires exactly ' + fn.parameters.length + " arguments');"
		, "    return Internal\\Native::call(" + key(fn) + ", [" + fn.parameterNames.map(name => '$' + name).join(', ') + ']);'
		, '}'
	].join('\n')).join('\n\n') + '\n';
	const parent = '\\' + model.namespace + '\\';
	const local = new Set([
		'Bytes', 'WithRecovery', 'LeanClosure', 'Some', 'Ok', 'Err'
		, ...model.records.map(r => r.name)
		, ...model.types.filter(n => n.kind === 'variant').map(n => n.publicType)]);
	const qualify = type => type.replace(/[\\\w]+/gu, part => local.has(part) ? parent + part : part);
	const classNames = new Set();
	const checked = model.functions.filter(fn => fn.parameters.some(site => site.callback?.direction === 'host')
		|| fn.result.callback && componentStructuredClosureRefuses(model.descriptor, model.descriptor.callbacks[fn.result.callback.index], true)
	).map(fn => {
		const base = fn.publicName.replace(/(?:^|_)([a-z])/gu, (_, letter) => letter.toUpperCase());
		let checkedName = base + 'Input';
		for(let n = 2; classNames.has(checkedName.toLowerCase()); ++n) checkedName = base + 'Input' + n;
		classNames.add(checkedName.toLowerCase());
		return { ...fn, checkedName };
	});
	if(checked.length) files['src/Api.php'] += '\nnamespace ' + model.namespace + '\\Checked;\n\n' + checked.map(fn => {
		const params = fn.parameterNames.map(name => 'mixed $' + name).join(', ');
		const args = fn.parameterNames.map(name => '$' + name).join(', ');
		const docs = fn.parameters.map((site, i) => '     * @param ' + qualify(inputDoc(site)) + ' $' + fn.parameterNames[i]).join('\n');
		return checkedClass({
			fn, parent, params, args, docs
			, probe: parent + "Internal\\Native::probe(" + key(fn) + ", [" + args + "])"
			, result: { docType: qualify((fn.result.callback ? 'LeanClosure&' : '') + doc(fn.result))
				, publicType: qualify(fn.result.callback ? 'LeanClosure' : fn.result.node.publicType) } });
	}).join('\n\n') + '\n';
	return checked;
};
