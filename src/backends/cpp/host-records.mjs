/** @file Project checked host records as C++ values owning their original shared objects. */
import {cIdentifier, cKeywords} from "../c/generate.mjs";
import {cComment, hostSlots} from "../c/editor.mjs";
import {editorText} from "../../binding-ir/editor-docs.mjs";

/**
 * Each public record owns its shared_ptrs and copied scalar values. Only the
 * synchronous call boundary needs temporary C tickets. Every getter and pin
 * is guarded before the next conversion so partial conversion is reversible.
 *
 * @param entries - Compiler-checked synchronous exports.
 * @param p - Private C API prefix.
 * @param ref - C++ scalar and host-class codecs.
 * @param occupied - Names already reserved by the binding.
 * @param api - Public declarations and reviewed field descriptions.
 */
export const cppHostRecords = (entries, p, ref, occupied, api) => {
	const types = new Map(), declarations = [], conversions = [];
	const reserve = name => {
		if(occupied.has(name) || cKeywords.has(name)) throw new TypeError("Colliding C++ host record name: " + name);
		occupied.add(name);
	};
	for(const e of entries) for(const t of [...e.parameters.map(a => a.type), e.result])
	{
		if(t.kind !== "host-record" || types.has(t.declaration)) continue;
		const name = t.declaration.split(".").at(-1), raw = p + cIdentifier(name);
		const encode = "lb_make_record_" + types.size, decode = "lb_read_record_" + types.size;
		[name, encode, decode].forEach(reserve);
		const labels = new Set([name]), fs = t.fields.map((f, i) => {
			const label = cIdentifier(f.name), member = cKeywords.has(label) ? label + "_" : label;
			if(labels.has(member) || /^lb_field_[0-9]+$/u.test(member)) throw new TypeError("Colliding C++ host record field: " + member);
			labels.add(member);
			return {member, label, codec: ref(f.type, name + "_field_" + i)};
		});
		const field = i => "lb_field_" + i;
		const record = api?.types.find(r => r.id === "lean:" + t.declaration);
		if(api && (record?.fields?.length !== fs.length || record.fields.some((f, i) => cIdentifier(f.name) !== fs[i].label)))
			throw new TypeError("C++ host record fields differ from " + t.declaration);
		const slots = hostSlots(p.slice(0, -1), record?.fields ?? t.fields, ["std", "boost", ...fs.map((_, i) => field(i))]);
		const getter = (i, codec) => {
			const doc = record?.fields[i].documentation;
			return cComment([...[doc?.summary, doc?.details].filter(Boolean).map(editorText)
				, codec.k ? "Returns a shared pointer to the original object." : "Returns an independent copy."]);
		};
		declarations.push("class " + name + " { friend class Binding; "
			+ fs.map(({codec: c}, i) => c.type + " " + field(i) + ";").join(" ")
			+ " public:\n/** Object fields must be non-null. The record remains usable after the binding closes. */\n"
			+ "explicit " + name + "(" + fs.map(({codec: c}, i) => c.type + " " + slots[i]).join(", ") + ") : "
			+ fs.map((_, i) => field(i) + "(std::move(" + slots[i] + "))").join(",") + " {"
			+ fs.flatMap(({codec: c}, i) => c.k ? ['if(!' + field(i) + ') throw std::invalid_argument("null C++ record member");'] : []).join(" ") + "} "
			+ fs.map(({codec: c, member}, i) => "\n" + getter(i, c) + "\n" + c.type + " " + member + "() const { return " + field(i) + "; }").join("") + " };");
		conversions.push("static " + raw + " " + encode + "(const " + name + "& v) { "
			+ fs.map(({codec: c}, i) => c.input("v." + field(i), "a" + i)).join(" ")
			+ raw + " out{}; check(" + raw + "_make(" + fs.map((_, i) => "a" + i).join(",") + ",&out)); return out; }"
			+ "\nstatic " + name + " " + decode + "(" + raw + " v) { return " + name + "{"
			+ fs.map(({codec: c, label}) => "[&]{ " + c.raw + " tmp{}; "
				+ (c.clear("tmp") ? "hd::Finally release([&]{ " + c.clear("tmp") + " }); " : "")
				+ "check(" + raw + "_get_" + label + "(v,&tmp)); return " + c.read("tmp") + "; }()").join(",")
			+ "}; }");
		const clear = v => "(void)" + raw + "_drop(&(" + v + "));";
		const read = v => decode + "(" + v + ")";
		const input = (v, a) => "auto " + a + "=" + encode + "(" + v + "); hd::Finally " + a + "_end([&]{ " + clear(a) + " });";
		types.set(t.declaration, {type: name, raw, clear, read, input});
	}
	return {types, declarations, conversions};
};
