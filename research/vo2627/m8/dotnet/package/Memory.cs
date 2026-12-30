using System.Collections;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text;

namespace VoGraph;

/// <summary>
/// Conversion between values and the unmanaged memory of one call. Every
/// block comes from the native heap, so the collector can neither move nor
/// free what the package reads. Dispose frees the blocks.
/// </summary>
internal sealed unsafe class Memory(Schema schema) : IDisposable
{
    private const int Depth = 1000;
    // A string with a lone surrogate has no UTF-8 form. Refuse it, never replace it.
    private static readonly UTF8Encoding Strict = new(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);
    private readonly List<nint> _blocks = [];

    public byte* Block(int size)
    {
        var block = (byte*)NativeMemory.AllocZeroed((nuint)Math.Max(size, 1));
        _blocks.Add((nint)block);
        return block;
    }

    /// <summary>A zeroed value of a type, as the header's init helper leaves it.</summary>
    public byte* Zeroed(TypeLayout type)
    {
        var block = Block(type.Size);
        // A variant starts with no case selected.
        if (type.Kind == Kind.Variant) *(uint*)(block + type.Fields[0].Offset) = uint.MaxValue;
        return block;
    }

    public void Dispose()
    {
        foreach (var block in _blocks) NativeMemory.Free((void*)block);
        _blocks.Clear();
    }

    /// <summary>Write one value of the named C type at the target.</summary>
    public void Write(string typeName, object? value, byte* target, string path, int depth = 0)
    {
        if (depth > Depth) throw new ArgumentException($"{path} is nested more than {Depth} levels deep");
        var type = schema.Types[typeName];
        switch (type.Kind)
        {
            case Kind.Nat:
                Spread(target, Limbs(value, path), 4);
                break;
            case Kind.Text:
                Spread(target, Utf8(value, path), 1);
                break;
            case Kind.Array:
            {
                var items = value is null ? throw new ArgumentNullException(path) : value as IList;
                if (items is null || value is string) throw new ArgumentException($"{path} must be a list, not {value.GetType().Name}");
                var element = schema.Types[type.Fields[0].Type];
                var block = items.Count == 0 ? null : Block(checked(items.Count * element.Size));
                for (var index = 0; index < items.Count; index++)
                    Write(element.Name, items[index], block + index * element.Size, $"{path}[{index}]", depth + 1);
                *(byte**)(target + 16) = block;
                *(nuint*)(target + 24) = (nuint)items.Count;
                break;
            }
            case Kind.Option:
                if (value is null) break;
                if (value is not Some some) throw new ArgumentException($"{path} must be null or Some, not {value.GetType().Name}");
                target[type.Fields[0].Offset] = 1;
                Place(target, type.Fields[1], some.Value, path + ".Value", depth);
                break;
            case Kind.Pair:
                if (value is null) throw new ArgumentNullException(path);
                if (value is not Pair pair) throw new ArgumentException($"{path} must be a Pair, not {value.GetType().Name}");
                Place(target, type.Fields[0], pair.First, path + ".First", depth);
                Place(target, type.Fields[1], pair.Second, path + ".Second", depth);
                break;
            case Kind.Variant:
            {
                var record = Record(value, path);
                if (!record.TryGetValue("kind", out var kind) || kind is not string name)
                    throw new ArgumentException($"{path} must name its case under \"kind\"");
                var cases = type.Fields[1].Cases!;
                var tag = cases.FindIndex(item => item.Name == name);
                if (tag < 0) throw new ArgumentException($"{path} has the unknown kind {name}");
                *(uint*)(target + type.Fields[0].Offset) = (uint)tag;
                Exact(record, cases[tag].Fields.Select(field => field.Name).Append("kind"), path);
                foreach (var field in cases[tag].Fields) Place(target, field, record[field.Name], $"{path}.{field.Name}", depth);
                break;
            }
            default:
            {
                var record = Record(value, path);
                Exact(record, type.Fields.Select(field => field.Name), path);
                foreach (var field in type.Fields) Place(target, field, record[field.Name], $"{path}.{field.Name}", depth);
                break;
            }
        }
    }

    /// <summary>Read one value of the named C type from the source.</summary>
    public object? Read(string typeName, byte* source)
    {
        var type = schema.Types[typeName];
        switch (type.Kind)
        {
            case Kind.Nat:
            {
                var (data, length) = SpanOf(source);
                return length == 0 ? BigInteger.Zero : new BigInteger(new ReadOnlySpan<byte>((byte*)data, checked(length * 4)), isUnsigned: true);
            }
            case Kind.Text:
            {
                var (data, length) = SpanOf(source);
                return length == 0 ? "" : Strict.GetString((byte*)data, length);
            }
            case Kind.Array:
            {
                var (address, length) = SpanOf(source);
                var data = (byte*)address;
                var element = schema.Types[type.Fields[0].Type];
                var items = new object?[length];
                for (var index = 0; index < length; index++) items[index] = Read(element.Name, data + index * element.Size);
                return items;
            }
            case Kind.Option:
                return source[type.Fields[0].Offset] == 0 ? null : new Some(Take(source, type.Fields[1]));
            case Kind.Pair:
                return new Pair(Take(source, type.Fields[0]), Take(source, type.Fields[1]));
            case Kind.Variant:
            {
                var (name, members) = type.Fields[1].Cases![checked((int)*(uint*)(source + type.Fields[0].Offset))];
                var record = new Dictionary<string, object?>(StringComparer.Ordinal) { ["kind"] = name };
                foreach (var field in members) record[field.Name] = Take(source, field);
                return record;
            }
            default:
            {
                var record = new Dictionary<string, object?>(StringComparer.Ordinal);
                foreach (var field in type.Fields) record[field.Name] = Take(source, field);
                return record;
            }
        }
    }

    /// <summary>Release what the package allocated for a result, as the header's clear helper does.</summary>
    public static void Clear(byte* result)
    {
        var owner = *(void**)result;
        var release = *(delegate* unmanaged[Cdecl]<void*, void>*)(result + 8);
        if (release is null) return;
        *(void**)result = null;
        *(void**)(result + 8) = null;
        release(owner);
    }

    private void Place(byte* target, Field field, object? value, string path, int depth)
    {
        if (!field.Pointer)
        {
            Write(field.Type, value, target + field.Offset, path, depth + 1);
            return;
        }
        var block = Block(schema.Types[field.Type].Size);
        Write(field.Type, value, block, path, depth + 1);
        *(byte**)(target + field.Offset) = block;
    }

    // The data pointer and the count of a number, a text or an array.
    private static (nint Data, int Length) SpanOf(byte* source) => ((nint)(*(byte**)(source + 16)), checked((int)*(nuint*)(source + 24)));

    private object? Take(byte* source, Field field) =>
        field.Pointer ? Read(field.Type, *(byte**)(source + field.Offset)) : Read(field.Type, source + field.Offset);

    private void Spread(byte* target, byte[] content, int width)
    {
        var block = content.Length == 0 ? null : Block(content.Length);
        if (block is not null) content.CopyTo(new Span<byte>(block, content.Length));
        *(byte**)(target + 16) = block;
        *(nuint*)(target + 24) = (nuint)(content.Length / width);
    }

    private static IDictionary<string, object?> Record(object? value, string path) => value switch
    {
        null => throw new ArgumentNullException(path),
        IDictionary<string, object?> record => record,
        _ => throw new ArgumentException($"{path} must be a dictionary from field name to value, not {value.GetType().Name}"),
    };

    private static void Exact(IDictionary<string, object?> record, IEnumerable<string> names, string path)
    {
        var expected = names.Order(StringComparer.Ordinal).ToList();
        if (!record.Keys.Order(StringComparer.Ordinal).SequenceEqual(expected))
            throw new ArgumentException($"{path} must have exactly the keys {string.Join(", ", expected)}");
    }

    // Limbs of 32 bits, least significant first. Only the integer types are
    // numbers here: a double, a decimal or a string is refused, not converted.
    private static byte[] Limbs(object? value, string path)
    {
        var number = value switch
        {
            null => throw new ArgumentNullException(path),
            BigInteger big => big,
            int n => n, long n => n, uint n => n, ulong n => n, short n => n, ushort n => n, byte n => n, sbyte n => n,
            _ => throw new ArgumentException($"{path} must be a BigInteger or an integer, not {value.GetType().Name}"),
        };
        if (number.Sign < 0) throw new ArgumentOutOfRangeException(path, "A natural number must not be negative");
        if (number.IsZero) return [];
        var bytes = number.ToByteArray(isUnsigned: true);
        Array.Resize(ref bytes, (bytes.Length + 3) / 4 * 4);
        return bytes;
    }

    private static byte[] Utf8(object? value, string path)
    {
        if (value is null) throw new ArgumentNullException(path);
        if (value is not string text) throw new ArgumentException($"{path} must be a string, not {value.GetType().Name}");
        try
        {
            return Strict.GetBytes(text);
        }
        catch (EncoderFallbackException)
        {
            throw new ArgumentException($"{path} holds a surrogate without its partner, which has no UTF-8 form");
        }
    }
}
