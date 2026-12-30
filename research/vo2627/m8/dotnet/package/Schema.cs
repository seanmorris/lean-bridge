using System.Text.RegularExpressions;

namespace VoGraph;

/// <summary>How a C struct of the package maps to a value.</summary>
public enum Kind { Nat, Text, Array, Option, Pair, Variant, Record }

/// <summary>One field of a C struct, or the union of a variant.</summary>
public sealed class Field
{
    public required string Name { get; init; }
    public required string Type { get; init; }
    public bool Pointer { get; init; }
    public int Offset { get; internal set; }
    /// <summary>The cases of a union, in tag order. Null for an ordinary field.</summary>
    public List<(string Name, List<Field> Fields)>? Cases { get; init; }
}

/// <summary>One C struct of the package, with the layout worked out here.</summary>
public sealed class TypeLayout
{
    public required string Name { get; init; }
    public required List<Field> Fields { get; init; }
    public int Size { get; internal set; }
    public int Align { get; internal set; }
    public Kind Kind { get; internal set; }
}

/// <summary>An operation the copy library declares.</summary>
public sealed record Operation(string Symbol, IReadOnlyList<string> Parameters, string Result);

/// <summary>
/// The C types of one installed package, read from its headers. Nothing is
/// generated ahead of time: the layout is computed by the C rules for a
/// 64-bit target and can be compared with the sizes the package ships.
/// </summary>
public sealed class Schema
{
    // Every struct starts with an owner pointer and a release function.
    private const int Bridge = 16;
    private static readonly Dictionary<string, (int Size, int Align)> Primitives = new()
    {
        ["uint8_t"] = (1, 1), ["uint32_t"] = (4, 4), ["size_t"] = (8, 8), ["char"] = (1, 1),
    };

    public Dictionary<string, TypeLayout> Types { get; } = new(StringComparer.Ordinal);
    public Dictionary<string, Operation> Operations { get; } = new(StringComparer.Ordinal);
    public Dictionary<string, string> Constants { get; } = new(StringComparer.Ordinal);

    public Schema(string includeDirectory)
    {
        var sources = new[] { "probe-graph-types.h", "probe-graph.h", "probe.h", "views.h" }
            .ToDictionary(name => name, name => File.ReadAllText(Path.Combine(includeDirectory, name)));
        foreach (var text in sources.Values)
            foreach (Match match in Regex.Matches(text, "^#define (\\w+) \"?([0-9a-fu]+)\"?$", RegexOptions.Multiline))
                Constants[match.Groups[1].Value] = match.Groups[2].Value;
        ParseTypes(sources["probe-graph-types.h"].Split('\n'));
        foreach (var type in Types.Values) Measure(type);
        foreach (Match match in Regex.Matches(sources["probe-graph.h"], "^uint32_t (probe_(\\w+)_graph)\\((.*)\\);$", RegexOptions.Multiline))
        {
            var names = match.Groups[3].Value.Split(", ").Select(parameter => Regex.Match(parameter, "(\\w+) \\*\\w+$").Groups[1].Value).ToList();
            Operations[match.Groups[2].Value] = new Operation(match.Groups[1].Value, names.Take(names.Count - 1).ToList(), names[^1]);
        }
    }

    // Struct definitions, with the inline helper functions between them skipped.
    private void ParseTypes(string[] lines)
    {
        for (var index = 0; index < lines.Length; index++)
        {
            var match = Regex.Match(lines[index], "^struct (\\w+) \\{$");
            if (!match.Success) continue;
            var fields = ParseFields(lines, ref index);
            if (fields.Count < 2 || fields[0].Name != "_bridge_owner" || fields[1].Name != "_bridge_release")
                throw new InvalidDataException($"{match.Groups[1].Value} does not start with the bridge fields");
            Types[match.Groups[1].Value] = new TypeLayout { Name = match.Groups[1].Value, Fields = fields.Skip(2).ToList() };
        }
    }

    // Fields up to the closing brace. Leaves the index on that brace.
    private static List<Field> ParseFields(string[] lines, ref int index)
    {
        var fields = new List<Field>();
        for (index++; ; index++)
        {
            var line = lines[index].Trim();
            if (line.StartsWith('}')) return fields;
            if (line is "void *_bridge_owner;" or "void (*_bridge_release)(void *owner);")
            {
                fields.Add(new Field { Name = Regex.Match(line, "_bridge_\\w+").Value, Type = "pointer", Pointer = true });
                continue;
            }
            if (line == "union {")
            {
                var cases = new List<(string, List<Field>)>();
                for (index++; lines[index].Trim() == "struct {"; index++)
                {
                    var members = ParseFields(lines, ref index);
                    cases.Add((Regex.Match(lines[index], "\\} (\\w+);").Groups[1].Value, members));
                }
                fields.Add(new Field { Name = Regex.Match(lines[index], "\\} (\\w+);").Groups[1].Value, Type = "union", Cases = cases });
                continue;
            }
            var declaration = Regex.Match(line, "^(const )?(\\w+) (\\*)?(\\w+);$");
            if (!declaration.Success) throw new InvalidDataException($"Unread declaration: {line}");
            fields.Add(new Field { Name = declaration.Groups[4].Value, Type = declaration.Groups[2].Value, Pointer = declaration.Groups[3].Success });
        }
    }

    private (int Size, int Align) Extent(Field field)
    {
        if (field.Pointer) return (8, 8);
        if (Primitives.TryGetValue(field.Type, out var primitive)) return primitive;
        var type = Measure(Types[field.Type]);
        return (type.Size, type.Align);
    }

    private static int Up(int value, int align) => (value + align - 1) / align * align;

    // Offsets by the C rules: each field at the next multiple of its alignment.
    private int Arrange(List<Field> fields, int start)
    {
        var at = start;
        foreach (var field in fields)
        {
            if (field.Cases is not null)
            {
                field.Offset = Up(at, 8);
                at = Up(field.Cases.Max(item => Arrange(item.Fields, field.Offset)), 8);
                continue;
            }
            var (size, align) = Extent(field);
            field.Offset = Up(at, align);
            at = field.Offset + size;
        }
        return at;
    }

    private TypeLayout Measure(TypeLayout type)
    {
        if (type.Size != 0) return type;
        type.Size = Up(Arrange(type.Fields, Bridge), 8);
        type.Align = 8;
        var names = string.Join(",", type.Fields.Select(field => field.Name));
        type.Kind = names switch
        {
            "data,length" => type.Fields[0].Type switch { "uint32_t" => Kind.Nat, "char" => Kind.Text, _ => Kind.Array },
            "has_value,value" => Kind.Option,
            "fst,snd" => Kind.Pair,
            "kind,cases" => Kind.Variant,
            _ => Kind.Record,
        };
        return type;
    }
}
