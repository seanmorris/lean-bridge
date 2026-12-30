"""Generate public calls from checked graph layouts and the seven selected sites."""
from pathlib import Path
import json
import sys

here = Path(__file__).resolve().parent
work, dest = map(Path, sys.argv[1:])
shapes = {"checked": 36, "tree": 47, "entries": 49, "nested": 42}
sites = [(1, "checked"), (2, "tree"), (3, "entries"), (4, "nested"),
         (5, "entries"), (6, "entries"), (7, "nested")]
def snake(s):
    return "".join("_" + c.lower() if c.isupper() else c for c in s)

def generate(host):
    m = json.loads((work / (host + ".model")).read_text())
    graph, sites_in = m["graph"], m["methods"]
    roots = m["metadata"]["roots"]
    assert [(v["tag"], v["shape"]) for v in sites_in] == sites
    assert all(v["type"] == shapes[v["shape"]] for v in sites_in)
    assert [v["tag"] for v in sites_in if "lookup" in v["operations"]] == [5, 6, 7]
    assert len(set(v["identity"] for v in sites_in)) == 7
    types = graph["types"]
    index = {t["id"]: i for i, t in enumerate(types)}
    assert len(types) == len(index) == 53
    ops = []
    for t in graph["layout"]["roots"]:
        key = t["bindingId"]
        name = t["name"].removeprefix("probe_")
        native = "box" if key == "lean:Probe.box" else name
        row = roots[key]
        assert row["parameters"] == [index[p] for p in t["parameters"]]
        assert row["result"] == index[t["result"]]
        ops.append((name, native, name, row))
    assert len(ops) == 26
    for name, conv in [("hashTrees", "entries"), ("entryTrees", "entries"), ("nestedTrees", "nested"),
                       ("badEntries", "entries"), ("badNested", "nested")]:
        row = roots["lean:Selected." + name]
        assert row["parameters"] == [shapes[conv]] and row["result"] == shapes[conv]
        ops.append((snake(name), snake(name), conv, row))
    assert len({t[0] for t in ops}) == 31
    rust = host == "rust"
    externs, copies, create, snapshot, sizes = [], [], [], [], []
    measurements = {line.split()[0]: line.split()[1:3]
                    for line in (dest / "metadata/sizes.txt").read_text().splitlines()}
    for i, node in enumerate(graph["layout"]["nodes"]):
        assert node["id"] == types[i]["id"]
        t = node["name"]
        size, align = measurements[t]
        if rust:
            assert graph["rawTypes"][i]["name"] == f"GraphRaw{i}"
            sizes.append(f"const _: () = assert!(std::mem::size_of::<GraphRaw{i}>() == {size} && std::mem::align_of::<GraphRaw{i}>() == {align});")
        else:
            sizes.append(f"static_assert(sizeof({t}) == {size} && alignof({t}) == {align});")
    for name, native, conv, row in ops:
        params, result = row["parameters"], row["result"]
        out = types[result]["name"]
        args = ", ".join(f"a{j}" for j in range(len(params)))
        fn = f"probe_{native}_graph"
        if rust:
            inputs = ", ".join(f"a{j}: &{graph['inputTypes'][i]['name']}" for j, i in enumerate(params))
            raw = ", ".join(f"a{j}: *const GraphRaw{i}" for j, i in enumerate(params))
            externs.append(f'fn {fn}({raw}, out: *mut GraphRaw{result}) -> u32;')
            copies.append(f"""pub fn {name}(&self, {inputs}) -> Answer<{out}> {{
        unsafe {{ graph_call_{conv}({fn}, {args}).map_err(Error::from) }}
    }}""")
        else:
            inputs = ", ".join(f"const {types[i]['name']}& a{j}" for j, i in enumerate(params))
            copies.append(f"""  {out} {name}({inputs}) const {{
    context();
    return detail::graph_call_{conv}({fn}, {args});
  }}""")
    for shape, i in shapes.items():
        t, raw = types[i]["name"], graph["layout"]["nodes"][i]["name"]
        tag = "site: u32, " if shape in ("entries","nested") else ""
        if rust:
            externs += [f"fn vo_{shape}(r: Runtime, {tag}x: *const GraphRaw{i}, out: *mut Token) -> i32;",
                        f"fn vo_snapshot_{shape}(r: Runtime, v: Token, out: *mut GraphRaw{i}) -> i32;"]
            snapshot.append(f"""pub fn snapshot_{shape}(&self) -> Answer<{t}> {{
        let mut scope = GraphScope::new(GraphBudget::new());
        let mut out = GraphOutput {{ value: GraphRaw{i}::default(), clear: graph_clear{i} }};
        unsafe {{
            status(vo_snapshot_{shape}(self.session.raw, self.token, &mut out.value))?;
            Ok(graph_from{i}(&out.value, 0, true, true, &mut scope)?)
        }}
    }}""")
        else:
            snapshot.append(f"""  {t} snapshot_{shape}() const {{
    {raw} out{{}};
    detail::GraphOwned<{raw}, {raw}_clear> guard(&out);
    check(vo_snapshot_{shape}(context(), token, &out));
    detail::GraphBudget b;
    return detail::graph_from{i}(out, 0, true, true, b);
  }}""")
    for site in sites_in:
        shape, i, tag = site["shape"], site["type"], site["tag"]
        op = snake(site["name"])
        t = types[i]["name"]
        arg = f"{tag}, " if shape in ("entries", "nested") else ""
        if rust:
            create.append(f"""pub fn view_{op}(&self, value: &{t}) -> Answer<Owner<'_>> {{
        let mut b = GraphBudget::new();
        graph_check{i}(value, 0, true, &mut b)?;
        let mut scope = GraphScope::new(b);
        let input = graph_to{i}(value, &mut scope)?;
        self.make({tag}, |out| unsafe {{ vo_{shape}(self.raw, {arg}&input, out) }})
    }}""")
        else:
            create.append(f"""  View view_{op}(const {t}& v) const {{
    detail::GraphBudget b;
    detail::graph_check{i}(v, 0, true, b);
    detail::GraphView{i} input(v);
    vo_view out{{}};
    check(vo_{shape}(context(), {arg}&input.value, &out));
    return View(state, out, {tag});
  }}""")
    source = (here / ("api.rs.in" if rust else "api.hpp.in")).read_text()
    for key, body in (("EXTERNS", externs), ("COPIES", copies), ("ROOTS", create), ("SNAPSHOTS", snapshot), ("SIZES", sizes)):
        source = source.replace("@" + key + "@", "\n".join(body))
    if rust:
        probe = m["metadata"]["identity"]
        header = (dest / "include/views.h").read_text()
        component = header.split('#define VO_COMPONENT "')[1].split('"')[0]
        src = dest / "rust/src"
        with (src / "graph.rs").open("a") as f:
            f.write(source.replace("@PROBE@", probe).replace("@COMPONENT@", component))
        with (src / "lib.rs").open("a") as f:
            f.write("\nmod graph;\npub use graph::{Session, Handle, Owner, Error, Ticket};\n")
        (dest / "rust/Cargo.toml").write_text((here / "crate.toml").read_text())
    else:
        (dest / "include/probe.hpp").write_text(source)

generate("cpp")
generate("rust")
