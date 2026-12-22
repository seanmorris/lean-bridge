/**
 * Type-specific XS projection for checked native-library-v1 components.
 *
 * @file
 */
import { nativeCType, nativeObjectType, nativeTypeKey, nativeCallbackDefault, nativeResourceReplyArgument, nativeAcceptsHostCallback, nativeReplyRejectedSymbol } from "../../build/native-model.mjs";
import { validateNativeRepresentation } from "../../analyze/native-types.mjs";
import { fixedPlatformInteger } from "../../abi/component-scalars.mjs";
import { perlCopiedAliases, perlAliasApiDocs, perlAliasPod } from "./copied-aliases.mjs";
import { validatePerlVariants, perlVariantConversions, perlVariantClasses, perlVariantPod } from "./copied-variants.mjs";
import { compileCopiedPerlGraphPackageModel, generateCopiedPerlGraphPackage } from "./copied-graph-package.mjs";
import { compileCallablePerlGraphPackageModel } from "./callable-graph-model.mjs";
import { generateCallablePerlGraphPackage } from "./callable-graph-package.mjs";
import { renderPerlDefault } from "./default-value.mjs";
import { perlStringLiteral } from "./naming.mjs";
import { nativeFinBoundPaths } from "../native/fin-refinements.mjs";
import { constructorRefinementLeaves } from "../../build/component-refinements.mjs";
import { publicParameterNames } from "../../binding-ir/public-parameters.mjs";
import { editorOverview, constraints } from "../../binding-ir/editor-docs.mjs";

const q = JSON.stringify;
const read = type => `lb_read_${nativeTypeKey(type)}`;
const write = type => `lb_write_${nativeTypeKey(type)}`;
const callbackHostClass = model => `${model.moduleName}::Runtime::Callback`;
const typeClass = (model, type) => type.kind === "callback"
	? `${model.moduleName}::Closure${nativeTypeKey(type)}`
	: `${model.moduleName}::${type.name.split(".").at(-1)}`;
const callbackNeedsRecovery = (model, type) => type.kind === "callback" && nativeResourceReplyArgument(type) === null && model.exports.some(item =>
	item.parameters.some((parameter, index) => parameter.type.kind === "callback"
		&& nativeTypeKey(parameter.type) === type.key
		&& item.refinements?.parameters[index]?.kind === "callback"));
const callbackClass = model => {
	const name = callbackHostClass(model);
	return [`package ${name};`, "sub new {"
		, `  die "${name}->new expects code and recovery\\n" unless @_ == 5 && defined($_[0]) && !ref($_[0]) && $_[0] eq '${name}';`
		, "  shift; my %fields = @_;"
		, '  die "expected code and recovery fields\\n" unless keys(%fields) == 2 && exists($fields{code}) && exists($fields{recovery});'
		, '  die "expected an unblessed CODE reference\\n" unless ref($fields{code}) eq "CODE";'
		, `  return bless \\%fields, '${name}';`, "}", "sub CLONE_SKIP { 1 }", ""];
};
const kind = (model, type) => {
	if(type.kind !== "resource") return `callback:${nativeTypeKey(type)}`;
	const source = model.sourceIdentity.modules.find(item => item.module === type.module);
	if(!source) throw new TypeError(`missing resource source identity: ${type.name}`);
	return `lean:${type.name}:${source.source.sha256}`;
};
const keep = expression => `lbp_keep(scope, ${expression})`;
const retain = (type, value) => nativeObjectType(type) ? `lean_inc(${value});` : "";
const unbox = (type, value) => {
	if(nativeObjectType(type)) return value;
	if(type.abi) return `((${nativeCType(type)})${type.abi.unbox}(${value}))`;
	if(["float32", "float64"].includes(type.name)) return `lean_unbox_${type.name === "float64" ? "float" : "float32"}(${value})`;
	if(type.name.endsWith("64")) return `lean_unbox_uint64(${value})`;
	if(type.name.endsWith("32")) return `lean_unbox_uint32(${value})`;
	return `((${nativeCType(type)})lean_unbox(${value}))`;
};
const box = (type, value) => {
	if(nativeObjectType(type)) return `(lean_inc(${value}), ${value})`;
	if(type.abi) return `${type.abi.box}(${value})`;
	if(["float32", "float64"].includes(type.name)) return `lean_box_${type.name === "float64" ? "float" : "float32"}(${value})`;
	if(type.name.endsWith("64")) return `lean_box_uint64(${value})`;
	if(type.name.endsWith("32")) return `lean_box_uint32(${value})`;
	return `lean_box(${value})`;
};

const fromPrimitive = type => {
	const name = fixedPlatformInteger(type.name, 64);
	if(name === "unit") return 'lbp_plain(aTHX_ value); if (SvOK(value)) croak("Unit requires undef"); return lean_box(0);';
	if(name === "bool") return 'lbp_plain(aTHX_ value); if (!SvIsBOOL(value)) croak("Bool requires true() or false()"); return SvTRUE(value) ? 1 : 0;';
	if(name === "char") return `
    lbp_plain(aTHX_ value); if (!SvPOK(value)) croak("Char requires a text scalar");
    STRLEN length, consumed; const U8 *bytes = (const U8 *)SvPVutf8(value, length);
    if (!length || length > 4 || !is_utf8_string_flags(bytes, length, UTF8_DISALLOW_SURROGATE | UTF8_DISALLOW_SUPER)) croak("Char requires one Unicode scalar");
    UV point = utf8_to_uvchr_buf(bytes, bytes + length, &consumed);
    if (consumed != length) croak("Char requires one Unicode scalar");
    return (uint32_t)point;`;
	if(/^uint/.test(name)) return `return (${nativeCType(type)})lbp_unsigned(aTHX_ value, UINT${name.match(/\d+/)[0]}_MAX);`;
	if(/^int\d/.test(name))
	{
		const bits = name.match(/\d+/)[0];
		return `return (uint${bits}_t)lbp_signed(aTHX_ value, INT${bits}_MIN, INT${bits}_MAX);`;
	}
	if(name === "float32" || name === "float64") return `lbp_plain(aTHX_ value); if (!SvNOK(value) && !SvIOK(value)) croak("Float requires a numeric scalar"); return (${nativeCType(type)})SvNV(value);`;
	if(name === "nat" || name === "int") return `
    SV *text = lbp_bigint_text(aTHX_ value, ${name === "nat" ? 1 : 0});
    STRLEN length; const char *bytes = SvPV(text, length); lbp_budget(scope, length);
    return ${keep(name === "nat" ? "lean_cstr_to_nat(bytes)" : "lb_native_int_parse(lean_mk_string_from_bytes(bytes, length))")};`;
	if(name === "string") return `
    lbp_plain(aTHX_ value); if (!SvPOK(value)) croak("String requires a text scalar");
    STRLEN length; const U8 *bytes = (const U8 *)SvPVutf8(value, length); lbp_budget(scope, length);
    if (!is_utf8_string_flags(bytes, length, UTF8_DISALLOW_SURROGATE | UTF8_DISALLOW_SUPER)) croak("String contains invalid Unicode");
    return ${keep("lean_mk_string_from_bytes((const char *)bytes, length)")};`;
	if(name === "bytes") return `
    lbp_plain(aTHX_ value); if (!SvPOK(value) || SvUTF8(value)) croak("ByteArray requires an octet string, not Unicode text");
    STRLEN length; const char *bytes = SvPV(value, length); lbp_budget(scope, length);
    lean_object *result = ${keep("lean_alloc_sarray(1, length, length)")};
    memcpy(lean_sarray_cptr(result), bytes, length); return result;`;
	throw new TypeError(`unsupported Perl scalar ${name}`);
};
const toPrimitive = type => {
	const name = fixedPlatformInteger(type.name, 64);
	if(name === "unit") return "return lbp_mortal(newSV(0));";
	if(name === "bool") return "return lbp_mortal(newSVsv(boolSV(value != 0)));";
	if(name === "char") return `
    if (value > 0x10ffff || (value >= 0xd800 && value <= 0xdfff)) croak("Invalid native Unicode scalar");
    U8 bytes[UTF8_MAXBYTES]; U8 *end = uvchr_to_utf8(bytes, value);
    SV *result = lbp_mortal(newSVpvn((const char *)bytes, end - bytes)); SvUTF8_on(result); return result;`;
	if(name.startsWith("uint")) return "return lbp_mortal(newSVuv(value));";
	if(/^int\d/.test(name)) return `return lbp_mortal(newSViv((int${name.match(/\d+/)[0]}_t)value));`;
	if(name === "float32" || name === "float64") return "return lbp_mortal(newSVnv(value));";
	if(name === "nat" || name === "int") return `
    lean_inc(value); lean_object *text = ${keep(`lb_native_${name}_text(value)`)};
    size_t length = lean_string_size(text) - 1; lbp_budget(scope, length);
    return lbp_bigint_from_text(aTHX_ lean_string_cstr(text), length);`;
	if(name === "string") return `
    size_t length = lean_string_size(value) - 1; lbp_budget(scope, length);
    SV *result = lbp_mortal(newSVpvn(lean_string_cstr(value), length)); SvUTF8_on(result); return result;`;
	if(name === "bytes") return `
    size_t length = lean_sarray_size(value); lbp_budget(scope, length);
    return lbp_mortal(newSVpvn((const char *)lean_sarray_cptr(value), length));`;
	throw new TypeError(`unsupported Perl scalar ${name}`);
};

// Refined callbacks share erased callback representations with unrefined ones. Keep the
// recovery beside the runtime callback context, not in the shared type or runtime, so an
// unrefined export can still accept a plain CODE reference while a refined site requires
// the exact descriptor. SAVEDESTRUCTOR_X bounds every record to the initiating call.
const callbackRecovery = type => {
	const name = `lb_callback_recovery_${type.key}`, cType = nativeCType(type.result);
	return `typedef struct ${name} {
  lbp_callback *callback;
  ${cType} value;
  struct ${name} *next;
} ${name};
static _Thread_local ${name} *${name}_head;
static void ${name}_drop(pTHX_ void *data) {
  ${name} *item = data, **cursor = &${name}_head;
  while (*cursor && *cursor != item) cursor = &(*cursor)->next;
  if (*cursor == item) *cursor = item->next;
  Safefree(item);
}
static void ${name}_install(pTHX_ uint64_t token, ${cType} value) {
  lb_native_callback native = lb_native_callback_lookup(token);
  if (!native.context) croak("registered callback recovery has no native context");
  ${name} *item; Newxz(item, 1, ${name});
  item->callback = (lbp_callback *)native.context; item->value = value;
  item->next = ${name}_head; ${name}_head = item;
  SAVEDESTRUCTOR_X(${name}_drop, item);
}
static ${cType} ${name}_get(lbp_callback *callback) {
  for (${name} *item = ${name}_head; item; item = item->next) if (item->callback == callback) {
    ${nativeObjectType(type.result) ? "lean_inc(item->value);" : ""}
    return item->value;
  }
  return ${nativeCallbackDefault(type.result)};
}`;
};

const conversion = (model, type) => {
	let from, to;
	if(type.kind === "primitive")
	{ from = fromPrimitive(type); to = toPrimitive(type); }
	if(type.kind === "variant") ({ from, to } = perlVariantConversions(model, type));
	if(type.kind === "host-null")
	{
		from = `
      SvGETMAGIC(value); lbp_budget(scope, sizeof(void *));
      if (!SvOK(value)) return ${keep(`lb_t${type.key}_null(lean_box(0))`)};
      ${nativeCType(type.element)} item = ${read(type.element)}(aTHX_ scope, value);
      ${retain(type.element, "item")}
      return ${keep(`lb_t${type.key}_value(item)`)};`;
		to = `
      lbp_budget(scope, sizeof(void *));
      ${retain(type, "value")} uint8_t present = lb_t${type.key}_has(value);
      if (!present) return lbp_mortal(newSV(0));
      ${retain(type, "value")} ${nativeCType(type.element)} item = lb_t${type.key}_get0(value);
      ${nativeObjectType(type.element) ? "lbp_keep(scope, item);" : ""}
      return ${write(type.element)}(aTHX_ scope, item);`;
	}
	if(type.kind === "option" || type.kind === "result")
	{
		const optional = type.kind === "option";
		const taggedOptions = optional && model.types.some(type => type.kind === "host-null");
		const branches = optional ? [["Some", type.element, "some"]] : [["Ok", type.arguments[0], "ok"], ["Err", type.arguments[1], "error"]];
		from = `
      SvGETMAGIC(value); lbp_budget(scope, sizeof(void *));
		${optional ? taggedOptions ? `if (lbp_is_branch(value, ${q(`${model.moduleName}::None`)})) {
        SV *item = lbp_branch_value(aTHX_ value, ${q(`${model.moduleName}::None`)});
        if (SvOK(item)) croak("Option None must not contain a payload");
        return ${keep(`lb_t${type.key}_none(lean_box(0))`)};
      }` : `if (!SvOK(value)) return ${keep(`lb_t${type.key}_none(lean_box(0))`)};` : ""}
      ${branches.map(([branch, child, constructor]) => `if (lbp_is_branch(value, ${q(`${model.moduleName}::${branch}`)})) {
        ${nativeCType(child)} item = ${read(child)}(aTHX_ scope, lbp_branch_value(aTHX_ value, ${q(`${model.moduleName}::${branch}`)}));
        ${retain(child, "item")}
        return ${keep(`lb_t${type.key}_${constructor}(item)`)};
      }`).join("\n      ")}
      croak("${optional ? "Option requires undef or the generated Some class" : "Except requires the generated Ok or Err class"}");`;
		to = `
      lbp_budget(scope, sizeof(void *));
      ${retain(type, "value")} uint8_t present = lb_t${type.key}_has(value);
		${optional ? taggedOptions ? `if (!present) return lbp_branch(aTHX_ ${q(`${model.moduleName}::None`)}, lbp_mortal(newSV(0)));` : "if (!present) return lbp_mortal(newSV(0));" : ""}
      ${branches.map(([branch, child], i) => `${optional ? "" : i === 0 ? "if (present)" : "else"} {
        ${retain(type, "value")} ${nativeCType(child)} item = lb_t${type.key}_get${i}(value);
        ${nativeObjectType(child) ? "lbp_keep(scope, item);" : ""}
        return lbp_branch(aTHX_ ${q(`${model.moduleName}::${branch}`)}, ${write(child)}(aTHX_ scope, item));
      }`).join("\n      ")}`;
	}
	if(type.kind === "tuple")
	{
		from = `
      SvGETMAGIC(value);
      if (!SvROK(value) || SvTYPE(SvRV(value)) != SVt_PVAV || SvOBJECT(SvRV(value)) || SvMAGICAL(SvRV(value))) croak("Prod requires a plain two-element array reference");
      AV *input = (AV *)sv_2mortal(SvREFCNT_inc(SvRV(value)));
      if (av_count(input) != 2) croak("Prod requires exactly two elements");
      lbp_budget(scope, 2 * sizeof(void *));
      /* Pin both slots before a child converter can invoke Perl code. */
      SV **entry0 = av_fetch(input, 0, 0); if (!entry0) croak("sparse Perl products are unsupported");
      SV *slot0 = sv_2mortal(SvREFCNT_inc(*entry0));
      SV **entry1 = av_fetch(input, 1, 0); if (!entry1) croak("sparse Perl products are unsupported");
      SV *slot1 = sv_2mortal(SvREFCNT_inc(*entry1));
      ${type.arguments.map((child, i) => `${nativeCType(child)} a${i} = ${read(child)}(aTHX_ scope, slot${i});`).join("\n      ")}
      ${type.arguments.map((child, i) => retain(child, `a${i}`)).join(" ")}
      return ${keep(`lb_t${type.key}_make(a0, a1)`)};`;
		to = `
      lbp_budget(scope, 2 * sizeof(void *));
      AV *output = (AV *)sv_2mortal((SV *)newAV());
      ${type.arguments.map((child, i) => `${retain(type, "value")} ${nativeCType(child)} a${i} = lb_t${type.key}_get${i}(value);
      ${nativeObjectType(child) ? `lbp_keep(scope, a${i});` : ""}
      av_push(output, SvREFCNT_inc(${write(child)}(aTHX_ scope, a${i})));`).join("\n      ")}
      return lbp_mortal(newRV_inc((SV *)output));`;
	}
	if(type.kind === "array" || type.kind === "list")
	{
		const list = type.kind === "list";
		from = `
      SvGETMAGIC(value);
      if (!SvROK(value) || SvTYPE(SvRV(value)) != SVt_PVAV || SvOBJECT(SvRV(value)) || (SvMAGICAL(SvRV(value)) && mg_find(SvRV(value), PERL_MAGIC_tied))) croak("${list ? "List" : "Array"} requires a plain array reference");
      AV *array = (AV *)sv_2mortal(SvREFCNT_inc(SvRV(value))); size_t length = av_count(array);
      if (length > 16 * 1024 * 1024 / sizeof(void *)) croak("native copied array exceeds the 16 MiB per-call limit");
      lbp_budget(scope, length * sizeof(void *));
      /* Pin the sequence before an element converter can invoke Perl code. */
      AV *slots = (AV *)sv_2mortal((SV *)newAV());
      if (length) av_extend(slots, length - 1);
      for (size_t i = 0; i < length; ++i) {
        SV **entry = av_fetch(array, i, 0); if (!entry) croak("sparse Perl ${list ? "Lists" : "arrays"} are unsupported");
        av_push(slots, SvREFCNT_inc(*entry));
      }
      lean_object *result = lean_alloc_array(length, length);
      /* Registration can fail and release result; every slot must already be valid. */
      for (size_t i = 0; i < length; ++i) lean_array_set_core(result, i, lean_box(0));
      lbp_keep(scope, result);
      for (size_t i = 0; i < length; ++i) {
        SV **entry = av_fetch(slots, i, 0); if (!entry) croak("sparse Perl arrays are unsupported");
        ${nativeCType(type.element)} item = ${read(type.element)}(aTHX_ scope, sv_2mortal(SvREFCNT_inc(*entry)));
        lean_array_set_core(result, i, ${box(type.element, "item")});
      }
      ${list ? `lean_inc(result); return ${keep(`lb_t${type.key}_from_array(result)`)};` : "return result;"}`;
		to = `
      ${list ? `lean_inc(value); value = ${keep(`lb_t${type.key}_to_array(value)`)};` : ""}
      size_t length = lean_array_size(value);
      if (length > 16 * 1024 * 1024 / sizeof(void *)) croak("native copied array exceeds the 16 MiB per-call limit");
      lbp_budget(scope, length * sizeof(void *));
      AV *array = (AV *)sv_2mortal((SV *)newAV());
      for (size_t i = 0; i < length; ++i) {
        SV *item = ${write(type.element)}(aTHX_ scope, ${unbox(type.element, "lean_array_get_core(value, i)")});
        av_push(array, SvREFCNT_inc(item));
      }
      return lbp_mortal(newRV_inc((SV *)array));`;
	}
	if(type.kind === "record")
	{
		const packageName = typeClass(model, type);
		from = `
      SvGETMAGIC(value);
      if (!lbp_is_branch(value, ${q(packageName)})) croak("expected ${packageName} with an exact class and plain untied hash");
      if (HvUSEDKEYS((HV *)SvRV(value)) != ${type.fields.length}) croak("record fields do not match the generated schema");
      HV *input = (HV *)sv_2mortal(SvREFCNT_inc(SvRV(value)));
      lbp_budget(scope, ${type.fields.length} * sizeof(void *));
      /* Pin every field before a child converter can invoke Perl code. */
      ${type.fields.map((field, i) => `SV *slot${i} = lbp_field(aTHX_ input, ${q(field.name)}, ${field.name.length});`).join("\n      ")}
      ${type.fields.map((field, i) => `${nativeCType(field.type)} a${i} = ${read(field.type)}(aTHX_ scope, slot${i});`).join("\n      ")}
      ${type.fields.map((field, i) => retain(field.type, `a${i}`)).join(" ")}
      return ${nativeObjectType(type) ? "lbp_keep(scope, " : ""}lb_t${type.key}_make(${type.fields.map((_, i) => `a${i}`).join(", ") || "lean_box(0)"})${nativeObjectType(type) ? ")" : ""};`;
		to = `
      lbp_budget(scope, ${type.fields.length} * sizeof(void *));
      HV *record = (HV *)sv_2mortal((SV *)newHV());
      ${type.fields.map((field, i) => `${retain(type, "value")} ${nativeCType(field.type)} a${i} = lb_t${type.key}_get${i}(value);
      ${nativeObjectType(field.type) ? `lbp_keep(scope, a${i});` : ""}
      hv_store(record, ${q(field.name)}, ${field.name.length}, SvREFCNT_inc(${write(field.type)}(aTHX_ scope, a${i})), 0);`).join("\n      ")}
      return sv_bless(lbp_mortal(newRV_inc((SV *)record)), gv_stashpv(${q(packageName)}, GV_ADD));`;
	}
	if(type.kind === "resource" || type.kind === "callback")
	{
		from = `return lbp_borrow(aTHX_ scope, value, ${q(kind(model, type))});`;
		// The native component exports `wrap` only for callback types accepted from
		// the host. Returned-closure-only types export `call` but no `wrap`; their
		// converter must therefore accept generated resource objects only.
		const acceptsHostCode = nativeAcceptsHostCallback(model, type);
		const recovered = callbackNeedsRecovery(model, type);
		const capture = nativeResourceReplyArgument(type) === -1;
		if(acceptsHostCode) from = `
	      SvGETMAGIC(value);
	      ${recovered || capture ? `if (lbp_is_branch(value, ${q(callbackHostClass(model))})) {
	        HV *descriptor = (HV *)sv_2mortal(SvREFCNT_inc(SvRV(value)));
	        if (HvUSEDKEYS(descriptor) != 2) croak("callback descriptor requires exactly code and recovery fields");
	        /* Pin both fields before recovery conversion can invoke Perl code. */
	        SV *code = lbp_field(aTHX_ descriptor, "code", 4);
	        SV *recovery_value = lbp_field(aTHX_ descriptor, "recovery", 8);
	        if (!SvROK(code) || SvTYPE(SvRV(code)) != SVt_PVCV || SvOBJECT(SvRV(code))) croak("callback descriptor code requires an unblessed CODE reference");
	        ${nativeCType(type.result)} recovery = ${read(type.result)}(aTHX_ scope, recovery_value);
	        uint64_t token = lbp_callback_new(aTHX_ scope, code, get_cv(${q(`${model.moduleName}::_callback_${type.key}`)}, 0), (void (*)(void))lb_callback_${type.key});
	        ${capture ? "lean_inc(recovery);" : `lb_callback_recovery_${type.key}_install(aTHX_ token, recovery);`}
	        return ${keep(`lb_t${type.key}_wrap(token${capture ? ", recovery" : ""})`)};
	      }` : ""}
	      if (SvROK(value) && SvTYPE(SvRV(value)) == SVt_PVCV) {
	        ${capture ? `croak("resource-returning callback requires ${callbackHostClass(model)}->new(code => ..., recovery => ...)");` : `uint64_t token = lbp_callback_new(aTHX_ scope, value, get_cv(${q(`${model.moduleName}::_callback_${type.key}`)}, 0), (void (*)(void))lb_callback_${type.key});
	        return ${keep(`lb_t${type.key}_wrap(token)`)};`}
	      }
	      ${from}`;
		to = `return lbp_resource(aTHX_ value, ${q(kind(model, type))}, ${q(typeClass(model, type))});`;
	}
	const recovered = callbackNeedsRecovery(model, type) ? `static ${nativeCType(type)} ${read(type)}_recovered(pTHX_ lbp_scope *scope, SV *value) {
	  SvGETMAGIC(value);
	  if (!lbp_is_branch(value, ${q(callbackHostClass(model))}))
	    croak("checked callback requires ${callbackHostClass(model)}->new(code => ..., recovery => ...)");
	  return ${read(type)}(aTHX_ scope, value);
	}\n` : "";
	return `static ${nativeCType(type)} ${read(type)}(pTHX_ lbp_scope *scope, SV *value) {\n${from}\n}\nstatic SV *${write(type)}(pTHX_ lbp_scope *scope, ${nativeCType(type)} value) {\n${to}\n}\n${recovered}`;
};

// Bounds come from the compiler-checked native model, never from the erased Nat type.
const perlParameterNames = (model, item) => {
	if(!model.sourceIdentity?.reviewedBindingIr) return item.parameters.map((_, index) => `arg${index}`);
	// Native exports retain Lean binder names. The reconciled IR owns the reviewed
	// API names, and its export ID distinguishes specializations of one declaration.
	const declaration = model.bindingIr.declarations.find(declaration => declaration.id === `lean:${item.name}`);
	if(!declaration || declaration.parameters.length !== item.parameters.length)
		throw new TypeError(`Missing reviewed Perl parameter contract for ${item.name}`);
	return declaration.parameters.map(parameter => parameter.name);
};
const perlDeclaration = (model, item) => {
	const declaration = model.bindingIr.declarations.find(value =>
		value.id === `lean:${item.name}`);
	if(!declaration || declaration.parameters.length !== item.parameters.length)
		throw new TypeError(`Missing Perl parameter contract for ${item.name}`);
	return declaration;
};
const perlDefaultWrappers = model => {
	if(!model.bindingIr.declarations.some(declaration =>
		declaration.parameters.some(parameter => parameter.optional))) return [];
	return model.exports.flatMap(item => {
		const declaration = perlDeclaration(model, item);
		const first = declaration.parameters.findIndex(parameter => parameter.optional);
		if(first < 0) return [];
		if(declaration.parameters.slice(first).some(parameter => !parameter.optional))
			throw new TypeError(`${declaration.id} has a default before a required positional parameter`);
		const resolveNamed = id => model.bindingIr.types.find(type => type.id === id);
		const fill = declaration.parameters.slice(first).map((parameter, offset) =>
			`    push @args, ${renderPerlDefault(parameter.default, parameter.type
				, resolveNamed, model.moduleName)} if @args == ${first + offset};`);
		return [`do {
  my $native = \\&${item.publicName};
  no warnings 'redefine';
  *${item.publicName} = sub {
    die "${item.publicName} expects ${first} to ${declaration.parameters.length} arguments\\n"
      if @_ < ${first} || @_ > ${declaration.parameters.length};
    my @args = @_;
${fill.join("\n")}
    return $native->(@args);
};
};`];
	});
};
const perlFinBounds = (model, item) => {
	if(!item.refinements) return null;
	// Reviewed APIs own their parameter names; ordinary-source positional names stay stable.
	const names = perlParameterNames(model, item);
	const paths = (refinement, path, direction) => {
		if(refinement?.kind !== "callback")
			return nativeFinBoundPaths(refinement, path, direction === "result", names);
		const producedParameters = direction === "host", producedResult = direction === "closure";
		const nested = refinement.parameters.flatMap((child, index) =>
			nativeFinBoundPaths(child, `${path}.arg${index}`, producedParameters));
		nested.push(...nativeFinBoundPaths(refinement.result, `${path}.result`, producedResult));
		return nested;
	};
	const parts = item.refinements.parameters.flatMap((refinement, index) =>
		paths(refinement, names[index], refinement?.kind === "callback" ? "host" : "parameter"));
	parts.push(...paths(item.refinements.result, "result"
		, item.refinements.result?.kind === "callback" ? "closure" : "result"));
	return parts.length ? parts.join("; ") : null;
};
const scalarFastType = type => type.kind === "primitive" && !["nat", "int", "string", "bytes"].includes(type.name);
// Packages without record or variant bounds keep their earlier closing sentence byte for byte.
const perlNominalFinNote = model => {
	const nominal = tree => tree !== null && typeof tree === "object" && (["record", "variant"].includes(tree.kind) || (tree.arguments ?? []).some(nominal));
	const callbacks = model.exports.some(item => item.refinements
		&& [...item.refinements.parameters, item.refinements.result].some(tree => tree?.kind === "callback"));
	const tail = callbacks
		? "Generic record instantiations remain unsupported. Synchronous host callbacks and returned Lean closures apply the same checks at their documented argument and result paths."
		: null;
	return model.exports.some(item => item.refinements && [...item.refinements.parameters, item.refinements.result].some(nominal))
		? `Every field of a record and only the fields of the active variant case are checked the same way; a rejection names the field path, such as C<arg0.inner.digit> or C<arg0.circle.radius>. ${tail ?? "Fin inside callbacks, generic record instantiations or reviewed Binding IR is not supported in CPAN packages."}`
		: tail ?? "Fin inside records, variants, callbacks or reviewed Binding IR is not supported in CPAN packages.";
};
// Compare a Lean Nat argument with its exact Fin bound before the guarded adapter runs.
// The surrounding scope still owns every argument, so croak releases them all.
// A top-level scalar leaf keeps its literal message. Inside containers the message is assembled
// only on rejection: the parameter name is the %s argument, every enclosing array or List level
// contributes "[%zu]" and its size_t loop index in order, and every option level contributes "?".
const finLeaf = (value, bound, name, path) => {
	const message = path.format ? `croak(${[q(`%s${path.format} is not below its Fin ${bound} bound`), q(name), ...path.indices.map(index => `(size_t)${index}`)].join(", ")})`
		: `croak("%s", ${q(`${name} is not below its Fin ${bound} bound`)})`;
	return `{ lean_object *bound = lean_cstr_to_nat(${q(bound)}); int below = lean_nat_lt(${value}, bound); lean_dec(bound);
      if (!below) ${message}; }`;
};
const dependentFinLeaf = (value, bound, name, boundName, path) => {
	const suffix = ` is not below its dependent Fin bound ${boundName}`;
	const message = path.format
		? `croak(${[q(`%s${path.format}${suffix}`), q(name), ...path.indices.map(index => `(size_t)${index}`)].join(", ")})`
		: `croak("%s", ${q(name + suffix)})`;
	return `{ int below = lean_nat_lt(${value}, ${bound});
      if (!below) ${message}; }`;
};
// Walk a converted argument along its refinement tree, borrowing every element: arrays are read
// in place, a list is viewed through its scope-owned array, an option is opened only when present,
// a product through both components and an Except through its active branch only. A Fin 0 leaf
// is therefore rejected exactly when it is present. The message names the parameter, the failing
// element's path and the leaf's own bound.
const finGuard = (type, refinement, value, name, depth = 0, path = { format: "", indices: [] }, parameters = { values: [], names: [] }) => {
	if(type.kind === "alias") return finGuard(type.target, refinement, value, name, depth, path, parameters);
	if(refinement.kind === "fin")
	{
		if(!parameters.reject) return finLeaf(value, refinement.bound, name, path);
		return `{ lean_object *bound = lean_cstr_to_nat(${q(refinement.bound)}); int below = lean_nat_lt(${value}, bound); lean_dec(bound);
      if (!below) ${parameters.reject(name, path, refinement)} }`;
	}
	if(refinement.kind === "fin-parameter")
	{
		const bound = parameters.values[refinement.parameter];
		const boundName = parameters.names[refinement.parameter];
		if(typeof bound !== "string" || typeof boundName !== "string")
			throw new TypeError(`${name}: dependent Fin has no earlier Nat parameter`);
		if(parameters.reject) return `if (!lean_nat_lt(${value}, ${bound})) ${parameters.reject(name, path, refinement)}`;
		return dependentFinLeaf(value, bound, name, boundName, path);
	}
	if(refinement.kind === "array" || refinement.kind === "list")
	{
		if(type.kind !== refinement.kind) throw new TypeError(`${name}: refinement does not match its ${type.kind} transport`);
		const items = type.kind === "list" ? `items${depth}` : value, index = `k${depth}`, element = `e${depth}`;
		const inner = { format: `${path.format}[%zu]`, indices: [...path.indices, index] };
		return `{ ${type.kind === "list" ? `lean_inc(${value}); lean_object *${items} = ${keep(`lb_t${nativeTypeKey(type)}_to_array(${value})`)};` : ""}
      for (size_t ${index} = 0; ${index} < lean_array_size(${items}); ++${index}) { lean_object *${element} = lean_array_get_core(${items}, ${index});
		${finGuard(type.element, refinement.arguments[0], element, name, depth + 1, inner, parameters)} } }`;
	}
	if(refinement.kind === "option" && type.kind === "option")
		return `{ lean_inc(${value}); if (lb_t${nativeTypeKey(type)}_has(${value})) { lean_inc(${value}); lean_object *v${depth} = ${keep(`lb_t${nativeTypeKey(type)}_get0(${value})`)};
		${finGuard(type.element, refinement.arguments[0], `v${depth}`, name, depth + 1, { format: `${path.format}?`, indices: path.indices }, parameters)} } }`;
	// Both product components are checked; an Except is checked only on its active branch.
	// Each projection consumes one reference, so the walk retains the value first.
	if(refinement.kind === "tuple" && type.kind === "tuple")
		return `{ ${refinement.arguments.map((child, index) => child === null ? "" : `lean_inc(${value}); lean_object *v${depth}_${index} = ${keep(`lb_t${nativeTypeKey(type)}_get${index}(${value})`)};
		${finGuard(type.arguments[index], child, `v${depth}_${index}`, name, depth + 1, { format: `${path.format}.${index}`, indices: path.indices }, parameters)}`).filter(Boolean).join("\n      ")} }`;
	if(refinement.kind === "result" && type.kind === "result")
	{
		const branch = index => refinement.arguments[index] === null ? "" : `lean_inc(${value}); lean_object *v${depth} = ${keep(`lb_t${nativeTypeKey(type)}_get${index}(${value})`)};
		${finGuard(type.arguments[index], refinement.arguments[index], `v${depth}`, name, depth + 1, { format: `${path.format}.${index ? "error" : "ok"}`, indices: path.indices }, parameters)}`;
		return `{ lean_inc(${value}); if (lb_t${nativeTypeKey(type)}_has(${value})) { ${branch(0)} } else { ${branch(1)} } }`;
	}
	// A record is walked field by field and a variant only on its active case, through the same
	// helpers that convert them; the path names each field and the case.
	if(refinement.kind === "record" && type.kind === "record")
		return `{ ${refinement.arguments.map((child, index) => child === null ? "" : `lean_inc(${value}); lean_object *v${depth}_${index} = ${keep(`lb_t${nativeTypeKey(type)}_get${index}(${value})`)};
		${finGuard(type.fields[index].type, child, `v${depth}_${index}`, name, depth + 1, { format: `${path.format}.${type.fields[index].name}`, indices: path.indices }, parameters)}`).filter(Boolean).join("\n      ")} }`;
	if(refinement.kind === "variant" && type.kind === "variant")
	{
		const key = nativeTypeKey(type);
		const cases = refinement.cases.map(({ arguments: children }, index) => children.every(child => child === null) ? "" : `if (t${depth} == ${index}u) { ${children.map((child, field) => child === null ? "" : `lean_inc(${value}); lean_object *v${depth}_${field} = ${keep(`lb_t${key}_get${index}_${field}(${value})`)};
		${finGuard(type.cases[index].fields[field].type, child, `v${depth}_${field}`, name, depth + 1, { format: `${path.format}.${type.cases[index].name}.${type.cases[index].fields[field].name}`, indices: path.indices }, parameters)}`).filter(Boolean).join("\n      ")} }`).filter(Boolean);
		return `{ lean_inc(${value}); uint32_t t${depth} = lb_t${key}_tag(${value});
      ${cases.join(" else ")} }`;
	}
	throw new TypeError(`${name}: checked ${refinement.kind} refinements are not implemented for cpan packages`);
};
// Prune only constructor leaves, retaining every Fin in mixed structural/nominal trees.
const finOnly = refinement => {
	if(refinement === null || ["subtype", "fin-field"].includes(refinement.kind)) return null;
	if(["fin", "fin-parameter"].includes(refinement.kind)) return refinement;
	// Callback bounds are enforced when the callback is invoked through its generated
	// callable adapter.  A public export receives only the callback handle here, so
	// there is no structural value for this outer guard to walk.
	if(refinement.kind === "callback") return null;
	if(refinement.kind === "checked-record")
	{
		const arguments_ = (refinement.arguments ?? []).map(finOnly);
		return arguments_.some(Boolean) ? { kind: "record", arguments: arguments_ } : null;
	}
	if(refinement.kind === "variant")
	{
		const cases = refinement.cases.map(branch => ({ ...branch, arguments: branch.arguments.map(finOnly) }));
		return cases.some(branch => branch.arguments.some(Boolean)) ? { ...refinement, cases } : null;
	}
	const children = refinement.arguments.map(finOnly);
	return children.some(Boolean) ? { ...refinement, arguments: children } : null;
};
// Project through scope-owned accessors, but retain only object leaves for validators.
// Array elements are borrowed boxes and scalar leaves must be unboxed before calling Lean.
const structuralConstructorGuard = (type, refinement, value, symbol, name, depth = 0, path = { format: "", indices: [] }) => {
	if(!constructorRefinementLeaves(refinement, type).length) return "";
	if(type.kind === "alias") return structuralConstructorGuard(type.target, refinement, value, symbol, name, depth, path);
	const leaf = (tree, current, validator, currentPath = path) => {
		if(path.reject) return `${retain(type, current)} if (!${validator}(${current})) ${path.reject(name, currentPath, tree)}`;
		const suffix = ` was rejected by ${tree.constructor}`;
		const message = currentPath.format ? [q(`%s${currentPath.format}${suffix}`), q(name), ...currentPath.indices.map(index => `(size_t)${index}`)].join(", ") : `"%s", ${q(name + suffix)}`;
		return `${retain(type, current)} if (!${validator}(${current})) croak(${message});`;
	};
	if(refinement.kind === "subtype") return leaf(refinement, value, symbol);
	if(refinement.kind === "checked-record")
	{
		if(type.kind !== "record") throw new TypeError(`${name}: checked-record refinement requires a record transport`);
		const nested = (refinement.arguments ?? []).map((tree, index) => {
			if(!constructorRefinementLeaves(tree, type.fields[index].type).length) return "";
			const field = type.fields[index], local = `v${depth}_${index}`;
			const call = `lb_t${nativeTypeKey(type)}_get${index}(${value})`;
			return `lean_inc(${value}); ${nativeCType(field.type)} ${local} = ${nativeObjectType(field.type) ? keep(call) : call};
      ${structuralConstructorGuard(field.type, tree, local, symbol + `_${index}`, name, depth + 1, { ...path, format: path.format + `.${field.name}` })}`;
		}).filter(Boolean);
		return `{ ${[...nested, leaf(refinement, value, symbol)].join("\n      ")} }`;
	}
	if(type.kind === "record" || type.kind === "variant")
	{
		const project = (field, tree, suffix, segment) => {
			if(!constructorRefinementLeaves(tree, field.type).length) return "";
			const local = `v${depth}${suffix}`, call = `lb_t${nativeTypeKey(type)}_get${suffix.slice(1)}(${value})`;
			return `lean_inc(${value}); ${nativeCType(field.type)} ${local} = ${nativeObjectType(field.type) ? keep(call) : call};
      ${structuralConstructorGuard(field.type, tree, local, symbol + suffix, name, depth + 1, { ...path, format: path.format + segment })}`;
		};
		if(type.kind === "record") return `{ ${type.fields.map((field, index) => project(field, refinement.arguments[index], `_${index}`, `.${field.name}`)).filter(Boolean).join("\n      ")} }`;
		const cases = type.cases.map((branch, index) => {
			const fields = branch.fields.map((field, position) => project(field, refinement.cases[index].arguments[position], `_${index}_${position}`, `.${branch.name}.${field.name}`)).filter(Boolean);
			return fields.length ? `if (t${depth} == ${index}u) { ${fields.join("\n      ")} }` : "";
		}).filter(Boolean);
		return `{ lean_inc(${value}); uint32_t t${depth} = lb_t${nativeTypeKey(type)}_tag(${value});
      ${cases.join(" else ")} }`;
	}
	const child = (index, expression, segment, indices = path.indices) => structuralConstructorGuard(type.arguments?.[index] ?? type.element, refinement.arguments[index], expression, `${symbol}_${index}`, name, depth + 1, { ...path, format: path.format + segment, indices });
	if(["array", "list"].includes(type.kind))
	{
		const items = type.kind === "list" ? `items${depth}` : value, index = `k${depth}`, element = `e${depth}`;
		return `{ ${type.kind === "list" ? `lean_inc(${value}); lean_object *${items} = ${keep(`lb_t${nativeTypeKey(type)}_to_array(${value})`)};` : ""}
      for (size_t ${index} = 0; ${index} < lean_array_size(${items}); ++${index}) { lean_object *${element} = lean_array_get_core(${items}, ${index});
      ${child(0, unbox(type.element, element), "[%zu]", [...path.indices, index])} } }`;
	}
	const project = index => {
		const inner = type.arguments?.[index] ?? type.element;
		if(!constructorRefinementLeaves(refinement.arguments[index], inner).length) return "";
		const local = `v${depth}_${index}`, call = `lb_t${nativeTypeKey(type)}_get${index}(${value})`;
		const segment = type.kind === "option" ? "?" : type.kind === "result" ? `.${index ? "error" : "ok"}` : `.${index}`;
		return `lean_inc(${value}); ${nativeCType(inner)} ${local} = ${nativeObjectType(inner) ? keep(call) : call};\n      ${child(index, local, segment)}`;
	};
	if(type.kind === "tuple") return `{ ${[0, 1].map(project).filter(Boolean).join("\n      ")} }`;
	if(type.kind === "option") return `{ lean_inc(${value}); if (lb_t${nativeTypeKey(type)}_has(${value})) { ${project(0)} } }`;
	if(type.kind === "result") return `{ lean_inc(${value}); if (lb_t${nativeTypeKey(type)}_has(${value})) { ${project(0)} } else { ${project(1)} } }`;
	throw new TypeError(`${name}: unsupported structural constructor transport`);
};
// The checked XS entry point reports the failed guard directly. Never parse
// croak text: conversion, budget, and interpreter errors must stay exceptions.
const checkedRejection = (model, declaration, names) => (name, path, tree) => {
	const labels = declaration.source.extensions["lean-lang.org/rejections"] ?? [];
	const label = labels.find(entry => entry.constructor === tree.constructor);
	const fin = tree.kind === "fin" || tree.kind === "fin-parameter";
	const code = fin ? "validation.fin" : label?.code ?? "validation.rejected";
	const text = value => `newSVpv(${q(value)}, 0)`;
	const parts = [text(name)];
	let slot = 0;
	for(const [, field, index] of path.format.matchAll(/\.(\w+)|(\[%zu\])|\?/gu))
		parts.push(index ? `newSVuv(${path.indices[slot++]})` : field && /^\d+$/u.test(field) ? `newSVuv(${field})` : text(field ?? "some"));
	if(label?.field) parts.push(text(label.field));
	const parameter = tree.kind === "fin" ? ["bound", tree.bound] : tree.kind === "fin-parameter" ? ["boundParameter", names[tree.parameter]] : null;
	return `{
      HV *issue = newHV(), *params = newHV();
      AV *path = newAV();
      ${parts.map(part => `av_push(path, ${part});`).join(" ")}
      ${parameter ? `hv_stores(params, ${q(parameter[0])}, ${text(parameter[1])});` : ""}
      hv_stores(issue, "code", ${text(code)});
      hv_stores(issue, "path", newRV_noinc((SV *)path));
      hv_stores(issue, "parameters", newRV_noinc((SV *)params));
      SV *error = sv_bless(newRV_noinc((SV *)issue), gv_stashpv("${model.moduleName}::Checked::Error", GV_ADD));
      LBP_LEAVE();
      ST(0) = sv_2mortal(error);
      XSRETURN(1);
    }`;
};
const publicXsub = (name, symbol, parameters, result, refinements, names, finish, reject = null) => {
	const refined = (refinements?.parameters ?? []).map((refinement, index) => [refinement, index]).filter(([refinement]) => refinement);
	const parameterContext = {
		values: parameters.map((_, index) => `a${index}`), names, reject
	};
	const guards = [
		...refined.map(([refinement, index]) => [finOnly(refinement), index]).filter(([refinement]) => refinement).map(([refinement, index]) => finGuard(parameters[index], refinement, `a${index}`, names[index], 0, { format: "", indices: [] }, parameterContext))
		, ...refined.filter(([refinement, index]) => constructorRefinementLeaves(refinement, parameters[index]).length)
			.map(([refinement, index]) => structuralConstructorGuard(parameters[index], refinement
				, `a${index}`, `${symbol}_refinement_${index}`, names[index], 0, { format: "", indices: [], reject }))];
	const rejection = refined.some(([refinement, index]) => constructorRefinementLeaves(refinement, parameters[index]).length) ? "Lean rejected an argument outside its checked refinement" : "Lean rejected an argument outside its Fin bound";
	if(reject) return `
void
${name}(...)
  PPCODE:
    if (items != ${parameters.length}) croak("${name} expects ${parameters.length} arguments");
    lbp_check_interpreter(aTHX);
    lbp_component_ready(aTHX);
    LBP_ENTER();
    ${parameters.map((type, i) => `${nativeCType(type)} a${i} = ${read(type)}(aTHX_ scope, ST(${i}));`).join("\n    ")}
    ${guards.join("\n    ")}
    AV *snapshot = newAV();
    SV *out = sv_2mortal(newRV_noinc((SV *)snapshot));
    ${parameters.map((type, i) => `av_push(snapshot, SvREFCNT_inc(${write(type)}(aTHX_ scope, a${i})));`).join("\n    ")}
    lbp_component_ready(aTHX);
    SvREFCNT_inc(out);
    LBP_LEAVE();
    ST(0) = sv_2mortal(out);
    XSRETURN(1);
`;
	const invoke = `${symbol}(${parameters.map((_, i) => `a${i}`).join(", ") || "lean_box(0)"})`;
	// A guarded adapter returns Option: none is a rejected refinement, some holds the boxed result.
	const call = guards.length ? `lean_object *checked = ${invoke};
    if (lean_is_scalar(checked)) croak(${q(rejection)});
    lean_object *boxed = lean_ctor_get(checked, 0);
    ${nativeObjectType(result) ? "lean_inc(boxed);" : ""}
    ${nativeCType(result)} result = ${nativeObjectType(result) ? "boxed" : `(${nativeCType(result)})${result.abi.unbox}(boxed)`};
    lean_dec(checked);` : `${nativeCType(result)} result = ${invoke};`;
	if(!guards.length && [...parameters, result].every(scalarFastType)) return `
void
${name}(...)
  PPCODE:
    if (items != ${parameters.length}) croak("${name} expects ${parameters.length} arguments");
    lbp_check_interpreter(aTHX);
    lbp_component_ready(aTHX);
    ${parameters.map((type, i) => `${nativeCType(type)} a${i} = ${read(type)}(aTHX_ NULL, ST(${i}));`).join("\n    ")}
    ${nativeCType(result)} result = ${symbol}(${parameters.map((_, i) => `a${i}`).join(", ") || "lean_box(0)"});
    lbp_component_ready(aTHX);
    ST(0) = ${write(result)}(aTHX_ NULL, result);
    XSRETURN(1);
`;
	return `
void
${name}(...)
  PPCODE:
    if (items != ${parameters.length}) croak("${name} expects ${parameters.length} arguments");
    lbp_check_interpreter(aTHX);
    lbp_component_ready(aTHX);
    LBP_ENTER();
    ${[...parameters.map((type, i) => `${nativeCType(type)} a${i} = ${refinements?.parameters?.[i]?.kind === "callback" && nativeResourceReplyArgument(type) === null ? `${read(type)}_recovered` : read(type)}(aTHX_ scope, ST(${i}));`), ...guards].join("\n    ")}
    ${parameters.map((type, i) => retain(type, `a${i}`)).join(" ")}
    ${call}
    ${nativeObjectType(result) ? "lbp_keep(scope, result);" : ""}
    ${finish}(aTHX_ scope);
    lbp_component_ready(aTHX);
    SV *out = ${write(result)}(aTHX_ scope, result);
    lbp_component_ready(aTHX);
    SvREFCNT_inc(out);
    LBP_LEAVE();
    ST(0) = sv_2mortal(out);
    XSRETURN(1);
`;
};

/**
 * Check Perl admission and namespace collisions before native linking.
 *
 * @param model - Compiler-checked native model and Binding IR.
 */
export const validatePerlModel = model => {
	if(model?.profile !== "native-library-v1" || model.pointerBits !== 64) throw new TypeError("Perl requires the checked native-library-v1 model");
	if(model.copiedGraph)
	{
		const { types } = (model.copiedGraph.callbacks ? compileCallablePerlGraphPackageModel : compileCopiedPerlGraphPackageModel)(model.bindingIr, model.moduleName);
		return [...types.some(type => type.kind === "option") ? ["Some"] : []
			, ...types.some(type => type.kind === "result") ? ["Ok", "Err"] : []];
	}
	model.types.forEach(type => {
		// `checked` and `reply` are compiler annotations consumed by the native
		// callback/refinement layers.  They are not fields of the closed native
		// representation, just as createNativeModel strips them before validating
		// its representation shapes.
		const { key, ...shape } = type;
		delete shape.checked; delete shape.reply;
		validateNativeRepresentation(shape);
		if(key !== nativeTypeKey(type)) throw new TypeError("native type identity changed");
	});
	const hostNull = model.types.some(type => type.kind === "host-null");
	for(const type of model.types.filter(type => type.kind === "host-null"))
		if(type.element.kind === "primitive" && type.element.name === "unit" || type.element.kind === "host-null")
			throw new TypeError("Perl HostNull payloads must retain a value distinct from undef");
	const branches = [...(model.types.some(type => type.kind === "option") ? [...hostNull ? ["None"] : [], "Some"] : [])
		, ...(model.types.some(type => type.kind === "result") ? ["Ok", "Err"] : [])];
	const classes = new Set(branches.map(name => `${model.moduleName}::${name}`));
	const reservedFields = new Set(["new", "DESTROY", "CLONE", "CLONE_SKIP", "can", "isa", "DOES", "VERSION", "import", "unimport", "AUTOLOAD", "BEGIN", "UNITCHECK", "CHECK", "INIT", "END"]);
	for(const type of model.types.filter(type => ["record", "resource", "callback", "variant"].includes(type.kind)))
	{
		const name = typeClass(model, type);
		if(classes.has(name)) throw new TypeError(`Perl class name collision: ${name}`);
		classes.add(name);
		if(type.kind === "record") for(const field of type.fields)
			if(reservedFields.has(field.name)) throw new TypeError(`Perl reserved record field: ${field.name}`);
	}
	validatePerlVariants(model, classes);
	return branches;
};

const perlSlots = declaration => publicParameterNames(declaration, raw => {
	const name = raw.replace(/[^a-zA-Z0-9_]/gu, "_");
	return /^[A-Za-z]/u.test(name) ? name : "arg_" + name;
});
const perlCheckedApi = (model, checked) => {
	const ns = model.moduleName + "::Checked";
	return [`package ${ns}::Error;`
		, "sub code { $_[0]->{code} }"
		, "sub path { $_[0]->{path} }"
		, "sub parameters { $_[0]->{parameters} }"
		, `package ${ns}::Inputs;`, "sub CLONE_SKIP { 1 }", `package ${ns};`
		, "use Hash::Util::FieldHash qw(fieldhash);"
		, ...checked.map(({ item: { publicName: fn } }) => `{
  fieldhash my %inputs;
  sub try_${fn} {
    die "try_${fn} expects list context\\n" unless wantarray;
    my $copy = _prepare_${fn}(@_);
    return (undef, $copy) if ref($copy) eq '${ns}::Error';
    my $token = bless \\do { my $slot }, '${ns}::Inputs';
    $inputs{$token} = $copy;
    return ($token, undef);
  }
  sub check_${fn} {
    my ($token, $error) = try_${fn}(@_);
    die $error if defined $error;
    return $token;
  }
  sub call_${fn} {
    die "expected checked inputs for ${fn}\\n"
      unless @_ == 1 && ref($_[0]) eq '${ns}::Inputs' && exists $inputs{$_[0]};
    return ${model.moduleName}::${fn}(@{$inputs{$_[0]}});
  }
}`)];
};

/**
 * Generate public functions and private XS converters from canonical native metadata.
 *
 * @param model - Compiler-checked native model and Binding IR.
 * @param receipt - Native compilation receipt with exact library and runtime identities.
 */
export const generatePerlBindingPackage = (model, receipt) => {
	if(model.copiedGraph) return (model.copiedGraph.callbacks ? generateCallablePerlGraphPackage : generateCopiedPerlGraphPackage)(model, receipt);
	const branches = validatePerlModel(model);
	const api = model.exports.map(item => {
		// Older low-level models have only positional XS slots. Don't invent
		// source names or attach a different export's documentation to them.
		const declaration = model.bindingIr.declarations.find(d => d.id === `lean:${item.name}`);
		const names = declaration ? perlSlots(declaration) : null;
		if(names && names.length !== item.parameters.length)
			throw new TypeError("Mismatched Perl signature for " + item.name);
		const checked = names && item.refinements?.parameters.some(Boolean)
			&& item.parameters.every(p => !["resource", "callback"].includes(p.type.kind));
		return { item, declaration, names, checked };
	});
	const checked = api.filter(operation => operation.checked);
	if(checked.length && model.types.some(t => t.name?.split(".").at(-1) === "Checked"))
		throw new TypeError("Perl class name collision: " + model.moduleName + "::Checked");
	const aliases = perlCopiedAliases(model);
	const recoveredCallbacks = model.types.some(type => callbackNeedsRecovery(model, type));
	const hostTrampolines = model.types.filter(type => type.kind === "callback"
		&& (nativeResourceReplyArgument(type) === null || nativeAcceptsHostCallback(model, type)));
	const resourceDescriptors = hostTrampolines.some(type => nativeResourceReplyArgument(type) === -1);
	const structuredCallables = model.types.some(type => type.kind === "callback"
		&& [...type.parameters, type.result].some(value =>
			["array", "host-null", "list", "option", "result", "tuple", "record", "variant"].includes(value.kind)));
	const takeRejected = model.types.some(t => t.kind === "callback" && t.reply) ? nativeReplyRejectedSymbol(model) : null;
	const replyError = '"Lean rejected a host callback result outside its Fin bound"';
	const finish = takeRejected ? "lbp_finish_checked" : "lbp_finish";
	const lines = ['#include "runtime.h"', '#include "component.h"'
		, ...takeRejected ? [`extern int ${takeRejected}(void);
static void lbp_finish_checked(pTHX_ lbp_scope *scope) {
  /* Consume even when finish rethrows an earlier Perl exception. */
  int rejected = ${takeRejected}();
  lbp_finish(aTHX_ scope);
  if (rejected) croak(${replyError});
}`] : []
		, `static void lbp_component_ready(pTHX) {
  if (!lean_bridge_native_component_ready(${q(`${model.component.id}:${receipt.nativeLibrary.sha256}`)})) croak("Lean runtime is not ready or has been retired");
}`
		, ""];
	for(const type of hostTrampolines)
	{
		lines.push(`typedef struct { ${type.parameters.map((p, i) => `${nativeCType(p)} argument${i};`).join(" ")} ${nativeCType(type.result)} result; int returned; } lb_callback_frame_${type.key};`);
		lines.push(`static ${nativeCType(type.result)} lb_callback_${type.key}(void *context, ${type.parameters.map((p, i) => `${nativeCType(p)} argument${i}`).join(", ")});`);
	}
	for(const type of model.types.filter(type => callbackNeedsRecovery(model, type)))
		lines.push(callbackRecovery(type));
	for(const type of model.types) lines.push(conversion(model, type));
	for(const type of hostTrampolines)
	{
		// Default return values are created by Lean's generated representation-safe helpers.
		// Failure remains pending until the initiating exported call returns.
		const fallback = nativeResourceReplyArgument(type) !== null ? "NULL" : callbackNeedsRecovery(model, type)
			? `lb_callback_recovery_${type.key}_get((lbp_callback *)context)`
			: nativeCallbackDefault(type.result);
		lines.push(`static ${nativeCType(type.result)} lb_callback_${type.key}(void *context, ${type.parameters.map((p, i) => `${nativeCType(p)} argument${i}`).join(", ")}) {
      lb_callback_frame_${type.key} frame = { ${type.parameters.map((_, i) => `.argument${i} = argument${i}`).join(", ")} };
      int ok = lbp_callback_invoke((lbp_callback *)context, &frame);
      ${type.parameters.map((p, i) => nativeObjectType(p) ? `lean_dec(argument${i});` : "").join(" ")}
      if (!ok || !frame.returned) return ${fallback};
      return frame.result;
    }`);
	}
	lines.push(`MODULE = ${model.moduleName}    PACKAGE = ${model.moduleName}`, "PROTOTYPES: DISABLE", "");
	for(const item of model.exports) lines.push(publicXsub(item.publicName, item.symbol, item.parameters.map(p => p.type), item.result, item.refinements ?? null, perlParameterNames(model, item), finish));
	for(const type of hostTrampolines)
	{
		lines.push(`
void
_callback_${type.key}(...)
  PPCODE:
    lbp_invocation *invocation = lbp_callback_current(aTHX);
    lbp_component_ready(aTHX);
    if (invocation->callback->invoker != cv) croak("wrong generated callback converter");${takeRejected ? `
    /* The runtime catches this converter exception before any application code runs. */
    if (${takeRejected}()) croak(${replyError});` : ""}
    lb_callback_frame_${type.key} *frame = invocation->frame;
    LBP_ENTER();
    ${type.parameters.map((p, i) => p.kind === "resource"
		? `SV *argument${i} = lbp_borrowed_resource(aTHX_ frame->argument${i}, ${q(kind(model, p))}, ${q(typeClass(model, p))});`
		: `SV *argument${i} = ${write(p)}(aTHX_ scope, frame->argument${i});`).join("\n    ")}
    SPAGAIN;
    PUSHMARK(SP); ${type.parameters.map((_, i) => `XPUSHs(argument${i});`).join(" ")} PUTBACK;
    int count = call_sv(invocation->callback->code, G_SCALAR);
    SPAGAIN;
    if (count != 1) croak("host callback must return one value");
    SV *returned = POPs;
    lbp_component_ready(aTHX);
    frame->result = ${read(type.result)}(aTHX_ scope, returned);
    ${retain(type.result, "frame->result")}
    frame->returned = 1;
    SPAGAIN;
    PUTBACK;
    LBP_LEAVE();
    XSRETURN_EMPTY;
`);
	}
	for(const type of model.types.filter(t => t.kind === "callback"))
	{
		const refinements = type.checked ? {
			parameters: [null, ...type.checked], result: null
		} : null;
		lines.push(`MODULE = ${model.moduleName}    PACKAGE = ${typeClass(model, type)}`
			, publicXsub("call", `lb_t${type.key}_call`, [type, ...type.parameters]
				, type.result, refinements
				, ["closure", ...type.parameters.map((_, index) => `arg${index}`)], finish));
	}
	lines.push(`BOOT:\n  lbp_check_interpreter(aTHX);\n  extern lean_object *${receipt.initializer}(uint8_t);\n  if (!lean_bridge_native_component_initialize(${q(`${model.component.id}:${receipt.nativeLibrary.sha256}`)}, (lean_bridge_native_initializer)${receipt.initializer})) croak("Lean component initialization failed");\n`);
	if(checked.length) lines.push(`MODULE = ${model.moduleName}    PACKAGE = ${model.moduleName}::Checked`, "");
	for(const { item, declaration, names } of checked)
		lines.push(publicXsub("_prepare_" + item.publicName, item.symbol, item.parameters.map(p => p.type),
			item.result, item.refinements, names, finish, checkedRejection(model, declaration, names)));
	const pm = [`package ${model.moduleName};`
		, "use strict;"
		, "use warnings;"
		, "use utf8;"
		, "use Math::BigInt;"
		, "use LeanBridge::Runtime;"
		, "use XSLoader;"
		, `our $VERSION = '0.001';`
		, `LeanBridge::Runtime::_load_component(__FILE__, ${perlStringLiteral(receipt.library)}, ${perlStringLiteral(receipt.nativeLibrary.sha256)}, ${perlStringLiteral(receipt.runtimeIdentity)}, { ${model.sourceIdentity.modules.map(item => `${perlStringLiteral(item.module)} => ${perlStringLiteral(item.source.sha256)}`).join(", ")} }, ${perlStringLiteral(model.component.id)});`
		, `XSLoader::load(__PACKAGE__, $VERSION);`
		, ...perlDefaultWrappers(model)
		, "sub true () { !!1 }"
		, "sub false () { !!0 }"
		, "sub CLONE_SKIP { 1 }"
		, ""];
	if(checked.length) pm.push(...perlCheckedApi(model, checked));
	if(recoveredCallbacks || resourceDescriptors) pm.push(...callbackClass(model));
	for(const branch of branches)
	{
		const name = `${model.moduleName}::${branch}`;
		if(branch === "None")
		{
			pm.push(`package ${name};`, "sub new {"
				, `  die "${name}->new expects no payload\\n" unless @_ == 1 && $_[0] eq '${name}';`
				, `  return bless { value => undef }, '${name}';`, "}", "");
			continue;
		}
		pm.push(`package ${name};`, "sub new {"
			, `  die "${name}->new expects one payload\\n" unless @_ == 2 && $_[0] eq '${name}';`
			, `  return bless { value => $_[1] }, '${name}';`, "}"
			, "sub value { $_[0]->{value} }", "");
	}
	for(const type of model.types.filter(t => ["record", "resource", "callback"].includes(t.kind)))
	{
		pm.push(`package ${typeClass(model, type)};`);
		if(type.kind === "record")
		{
			const name = typeClass(model, type);
			pm.push("sub new {"
				, `  die "${name}->new expects named fields\\n" unless @_ % 2 == 1 && $_[0] eq '${name}';`
				, "  shift; my %fields;", "  while (@_) {"
				, "    my ($key, $value) = splice @_, 0, 2;"
				, '    die "invalid record field\\n" if !defined($key) || ref($key);'
				, "    $fields{$key} = $value;", "  }", `  my @required = qw(${type.fields.map(f => f.name).join(" ")});`,
				'  die "record fields do not match the generated schema\\n" if keys(%fields) != @required || grep { !exists $fields{$_} } @required;',
				`  return bless \\%fields, '${name}';`, "}");
			for(const field of type.fields) pm.push(`sub ${field.name} { $_[0]->{${field.name}} }`);
		} else pm.push("our @ISA = ('LeanBridge::Runtime::Resource');", "sub CLONE_SKIP { 0 }");
	}
	pm.push(...perlVariantClasses(model));
	pm.push("1;", "", "__END__", "=head1 NAME", "", `${model.moduleName} - Generated functions from ${model.component.name}`, "", "=head1 API", "");
	if(api.some(op => op.names)) pm.splice(pm.indexOf("=head1 NAME"), 0, "", "=encoding utf8", "");
	for(const { item, declaration, names, checked: available } of api)
	{
		pm.push(`=head2 ${item.publicName}`, "", `Calls C<${item.name}> in the compiled Lean component.`, "");
		if(names)
		{
			const args = names.map(n => "$" + n).join(", ");
			const fn = item.publicName;
			pm.push(`    ${model.moduleName}::${fn}(${args})`, "");
			for(const line of editorOverview(model.bindingIr, declaration, names))
				if(line) pm.push(line.replace(/^=/u, "E<61>"), "");
			for(const [i, slot] of names.entries())
				for(const rule of constraints(item.refinements?.parameters[i], names, slot)) pm.push(rule + ".", "");
			if(available) pm.push(`    my ($inputs, $error) = ${model.moduleName}::Checked::try_${fn}(${args});`
				, `    my $result = ${model.moduleName}::Checked::call_${fn}($inputs) unless $error;`, ""
				, `Use C<check_${fn}> instead of C<try_${fn}> to throw the error. The check copies the arguments without calling the operation. The call uses this private copy. A rejection has C<code>, C<path>, and C<parameters> methods. Invalid Perl representations still throw exceptions.`, "");
		}
		const bounds = perlFinBounds(model, item);
		if(bounds) pm.push(`Checked Lean ${bounds.includes(" checked by ") || bounds.includes("proof-backed record") ? "refinements" : "Fin bounds"}: ${bounds}.`, "");
		if(aliases.length) pm.push(perlAliasApiDocs(model, item), "");
	}
	if(aliases.length) pm.push(...perlAliasPod(model, aliases, structuredCallables));
	pm.push(...perlVariantPod(model));
	if(branches.length) pm.push("=head1 COPIED VALUES", ""
		, `${model.types.some(type => type.kind === "host-null") ? "At nullable payload sites, only the compiler-authenticated HostNull wrapper uses undef. Option uses None->new() for None and Some->new($value) for Some; Some->new(undef) is a present HostNull null, while None->new() is Option.none. HostNull(Option T) uses undef for HostNull null and None->new() for its Option.none payload." : "Option uses undef for None and Some->new($value) for Some, including Some->new(undef)."} Unit uses undef only at Unit-typed sites. Except uses distinct Ok->new($value) and Err->new($value) objects; ->value returns the payload. Branch classes live under this component's namespace. Prod uses a plain two-element array reference; nested pairs stay nested.`
		, "", "Branches are mutable one-field hashes. Calls check the exact class and field set, reject tied branches and products, and copy their contents. Returned arrays, records and payloads are independent of input values. Perl reference equality is not deep value equality. The shared per-call copied-value limit is 16 MiB; schema nesting is limited to 32 levels. " + (structuredCallables ? "Callbacks accept and return these copied values. Resources and callbacks inside copied values remain unsupported." : "Compound callbacks and resources inside copied values are unsupported."), "");
	if(model.types.some(type => type.kind === "list")) pm.push("=head1 LISTS", ""
		, "Lean List inputs, results and record fields use copied plain array references. Calls reject blessed, tied and sparse arrays. Empty Lists, order, duplicates and nesting are preserved. Slots are pinned before element conversion can invoke Perl code. Returned arrays and mutable payloads own independent storage. List and Array retain distinct IR/native identities. Typed Lean helpers perform List conversion without inspecting cons-cell layouts. The shared per-call copied-value limit is 16 MiB; " + (structuredCallables ? "List callback arguments and results use independent plain array references." : "List callback payloads remain unsupported."), "");
	if(model.types.some(type => type.kind === "array" || type.kind === "record")) pm.push("=head1 ARRAYS AND RECORDS", ""
		, "Lean Array values use plain dense array references. Calls reject blessed, tied and sparse arrays. Copied records use generated classes with named fields and accessors. Record keyword arguments keep Perl's last-value-wins hash semantics, including new(%old_fields, field => $replacement). Constructors reject missing, extra or unnamed fields; calls require the exact generated class and reject tied hashes and subclasses. Empty records and one-field records retain their named types."
		, "", "Array slots and record fields are pinned before conversion can invoke Perl code. Returned arrays, records, octet strings and Math::BigInt payloads own independent copied storage. Reference equality is not deep value equality. Nested copied values share a 16 MiB conversion budget and a 32-level schema limit; these are not limits on all Perl allocations or Lean working memory. Recursive copied types remain unsupported.", "");
	if(resourceDescriptors) pm.push("=head1 RESOURCE CALLBACKS", ""
		, `A callback returning a resource with no argument of that type takes ${callbackHostClass(model)}->new(code => sub { ... }, recovery => $resource). Lean retains the checked recovery object while the closure exists. A failed call still raises its original exception after cleanup.`, "");
	if(structuredCallables) pm.push("=head1 STRUCTURED CALLBACKS", ""
		, "Synchronous callbacks accept and return acyclic copied arrays, Lists, options, results, products, records, variants and aliases. Use the same generated classes and plain containers as ordinary arguments and results. Callback arguments, results and returned Lean closure captures own independent copied storage."
		, "", (recoveredCallbacks ? `Pass unrefined host callbacks as CODE references. A checked host callback requires ${callbackHostClass(model)}->new(code => $callback, recovery => $value); the generated adapter validates and copies the typed recovery before Lean or the callback runs. ` : "Pass host callbacks as CODE references. ") + "Lean may not retain them after the exported call returns. Returned Lean closures provide call, close and closed; close each closure when finished. Original Perl exception objects are rethrown after native cleanup. Closing a closure during argument conversion does not invalidate the borrow held by its active call."
		, "", "Copied-value conversion uses the existing 16 MiB scope budget and 32-level schema bound. Recursive callback payloads, resource-containing aggregates and asynchronous callbacks remain unsupported.", "");
	else if(recoveredCallbacks) pm.push("=head1 CHECKED CALLBACKS", ""
		, `Pass unrefined host callbacks as CODE references. A checked host callback requires ${callbackHostClass(model)}->new(code => $callback, recovery => $value). The generated adapter validates and copies the typed recovery before Lean or the callback runs. Recovery is used only while an exception is pending; the original Perl exception is rethrown after native cleanup. Lean may not retain host callbacks after the exported call returns.`, "");
	const subtype = tree => tree?.kind === "subtype" || (tree?.arguments ?? []).some(subtype)
		|| (tree?.cases ?? []).some(branch => branch.arguments.some(subtype));
	if(model.exports.some(item => item.refinements && [...item.refinements.parameters, item.refinements.result].some(subtype)))
		pm.push("=head1 CHECKED VALUES", ""
			, "A Lean C<Subtype> parameter over a primitive base takes the plain base value: L<Math::BigInt> for C<Nat> and C<Int>, an ordinary integer for machine words, a text scalar for C<String> and an octet string for C<ByteArray>. The exported checked constructor named at each function runs on the argument after every Fin bound passed and before the guarded adapter or the exported function; a rejected value dies with a message naming the parameter and the constructor, and the function receives the constructed value. Results are projected to their base value after Lean returns. Each checked site is listed as C<arg0 checked by Module.constructor> at its function.", "");
	const hasRefinement = (tree, kind) => tree !== null && (tree.kind === kind
		|| (tree.arguments ?? []).some(child => hasRefinement(child, kind))
		|| (tree.cases ?? []).some(branch => branch.arguments.some(child => hasRefinement(child, kind))));
	const checkedRecords = model.exports.some(item => item.refinements
		&& [...item.refinements.parameters, item.refinements.result]
			.some(tree => hasRefinement(tree, "checked-record")));
	if(checkedRecords) pm.push("=head1 CHECKED RECORDS", ""
		, "Checked records use generated classes containing only payload fields. Pass L<Math::BigInt> for C<Nat> fields and plain array references for copied arrays. Checked records may occur directly or through arrays, Lists, options, products, Except branches, plain record fields and active variant fields. Every nested Fin bound and Subtype constructor runs before the record constructor at that exact path. A rejection names the failing path and check. A normalizing constructor changes the record received by Lean without changing the caller's record. Results project payload fields after Lean constructs the proofs. No proof object or input constructor is needed for a result-only export. Ordinary and independently reviewed APIs preserve each site's constructor choices. A top-level closed generic checked record retains its compiler-authenticated type and value indices and may select Subtype constructors for payload fields. Generic checked records nested inside another value, Fin-refined fields inside a generic checked record, other dependent forms beyond the recorded closed fields, recursive checked records, callbacks and identity-bearing payloads remain unsupported.", "");
	const dependentFin = model.exports.some(item => item.refinements
		&& item.refinements.parameters.some(tree =>
			hasRefinement(tree, "fin-parameter")));
	if(model.exports.some(item => {
		const bounds = perlFinBounds(model, item);
		return bounds && bounds.includes(" < ");
	})) pm.push("=head1 BOUNDED INTEGERS", ""
		, "Lean C<Fin n> parameters and results are L<Math::BigInt> values below C<n>. Each argument is compared with its exact bound, including bounds wider than 64 bits, before the guarded adapter or the exported function runs. A value that is not a Math::BigInt, or a negative one, is rejected as for Nat; a value at or above its bound dies with a message naming the Lean parameter and bound. C<Fin 0> has no values, so every call to a function taking one dies. Results are Math::BigInt values below their declared bound. "
			+ (dependentFin ? "A bound listed at a function as an earlier parameter name, from a Lean signature such as C<(n : Nat) -> Fin n -> a>, is that argument's value in the same call. Both Math::BigInt arguments are checked as Nat first; rejection names the value and its bound parameter, such as C<arg1 is not below its dependent Fin bound arg0>. " : "")
			+ "Inside arrays, Lists and options every present element is checked the same way before the guarded adapter or the exported function runs, so a C<Fin 0> element is rejected while an empty array or an undefined option is accepted; each checked path is listed as C<arg0[*]? < n> at its function, and a rejection names the failing element's own path and bound, such as C<arg0[2]? is not below its Fin 10 bound>. " + perlNominalFinNote(model), "");
	pm.push("=head1 OWNERSHIP", "", "Close resource and closure objects when finished. Host callbacks are synchronous and may not be retained by Lean.", "", "=cut", "");
	const publicModule = `lib/${model.moduleName.replaceAll("::", "/")}.pm`;
	return {
		"Component.xs": `${lines.join("\n")}\n`
		, [publicModule]: pm.join("\n")
		, "binding-manifest.json": JSON.stringify({
			schemaVersion: 1
			, backend: "perl"
			, profile: "native-library-v1"
			, bindingIrSha256: model.bindingIrSha256
			, publicModule
			, runtimeIdentity: receipt.runtimeIdentity
			, ...aliases.length ? { aliases } : {}
		}, null, 2) + "\n"
	};
};
