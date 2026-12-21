/**
 * Apply Perl-only namespace and export names after semantic lowering.
 *
 * @file
 */

/**
 * Convert a source export's leaf name to Perl's generated function spelling.
 *
 * @param value - Source declaration leaf name.
 */
export const perlExportName = value => value.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();

/**
 * Quote source data without Perl interpolation or JSON escape semantics.
 *
 * @param value - Literal string to preserve in generated Perl source.
 */
export const perlStringLiteral = value => `'${value.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;

/**
 * Validate one Perl projection without changing the canonical source declarations.
 *
 * @param moduleName - Selected CPAN module namespace.
 * @param declarations - Checked native source declarations.
 */
export const projectPerlNames = (moduleName, declarations) => {
	if(!/^LeanBridge::[A-Za-z][A-Za-z0-9_]*(?:::[A-Za-z][A-Za-z0-9_]*)*$/.test(moduleName) || /^LeanBridge::Runtime(?:::|$)/.test(moduleName))
		throw new TypeError("native-library-v1: invalid or reserved Perl module name");
	const names = new Set(["true", "false", "close", "closed", "DESTROY", "CLONE", "CLONE_SKIP"]);
	return declarations.map(declaration => {
		const publicName = perlExportName(declaration.name.split(".").at(-1));
		if(names.has(publicName)) throw new TypeError(`native-library-v1: Perl name collision: ${publicName}`);
		names.add(publicName);
		return { ...declaration, publicName };
	});
};

/**
 * The CPAN module a native component is published under: the configured
 * `targets.cpan.module`, or `LeanBridge::` followed by the project name in Pascal case.
 *
 * @param settings - The export configuration's `targets.cpan`, if any.
 * @param component - The native model's component identity.
 */
export const cpanModuleName = (settings, component) => settings?.module
	?? `LeanBridge::${component.name.split(/[^A-Za-z0-9]+/).filter(Boolean).map(part => part[0].toUpperCase() + part.slice(1)).join("")}`;

/**
 * The Perl view of a native model. The shared model every native target packages from
 * carries no Perl namespace and no Perl export names, so packages for other languages do
 * not change when CPAN is built alongside them. The CPAN projection adds both here.
 * Models written before that change already carry them; they are used as they are and
 * must name the same module.
 *
 * @param model - Compiled native model.
 * @param moduleName - CPAN module to project under.
 */
export const perlModelView = (model, moduleName) => {
	if(model.moduleName !== undefined)
	{
		if(moduleName !== undefined && moduleName !== model.moduleName) throw new TypeError("native-library-v1: the model names a different Perl module");
		return model;
	}
	if(moduleName === undefined) throw new TypeError("native-library-v1: a Perl projection needs a module name");
	return { ...model, moduleName, exports: projectPerlNames(moduleName, model.exports) };
};
