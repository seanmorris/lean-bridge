using System.IO.Compression;
using System.Reflection.Metadata;
using System.Reflection.Metadata.Ecma335;
using System.Reflection.PortableExecutable;
using System.Security.Cryptography;
using System.Text.Json;

// Inspect application assemblies as data. Do not load or run either package.
static void Require(bool ok, string why) { if (!ok) throw new InvalidDataException(why); }
static byte[] ReadDll(string zip, string member) {
    using var z = ZipFile.OpenRead(zip);
    using var src = z.Entries.Single(e => e.FullName == member).Open();
    using var dst = new MemoryStream(); src.CopyTo(dst); return dst.ToArray();
}
static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
const string revision = "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9";
var images = args.Take(2).Select(z => ReadDll(z, args[2])).ToArray();
var pes = images.Select(b => new PEReader(new MemoryStream(b))).ToArray();
var readers = pes.Select(p => p.GetMetadataReader()).ToArray();
byte[] Slice(int i, int start, int length) => pes[i].GetMetadata().GetContent(start, length).ToArray();
var common = new SortedDictionary<string,string>();
void Same(string name, byte[] a, byte[] b) {
    Require(a.AsSpan().SequenceEqual(b), name); common.Add(name, Hash(a));
}
foreach (var heap in new[] { HeapIndex.String, HeapIndex.UserString }) {
    byte[] Heap(int i) => Slice(i, readers[i].GetHeapMetadataOffset(heap), readers[i].GetHeapSize(heap));
    Same(heap.ToString(), Heap(0), Heap(1));
}
// Every metadata row must match. Attribute value offsets can move in #Blob when the revision is added.
// Compare the actual payloads referenced by those rows, not their heap offsets.
foreach (var table in Enum.GetValues<TableIndex>()) {
    int count = readers[0].GetTableRowCount(table);
    Require(count == readers[1].GetTableRowCount(table), "row count: " + table);
    if (count == 0 || table == TableIndex.CustomAttribute) continue;
    byte[] Table(int i) => Slice(i, readers[i].GetTableMetadataOffset(table), checked(count * readers[i].GetTableRowSize(table)));
    Same("table:" + table, Table(0), Table(1));
}
var changes = new List<string[]>();
foreach (var h in readers[0].CustomAttributes) {
    var attrs = readers.Select(r => r.GetCustomAttribute(h)).ToArray();
    Require(attrs[0].Parent == attrs[1].Parent && attrs[0].Constructor == attrs[1].Constructor, "attribute target");
    var blobs = readers.Select((r,i) => r.GetBlobBytes(attrs[i].Value)).ToArray();
    if (blobs[0].AsSpan().SequenceEqual(blobs[1])) { common.Add("attribute:" + MetadataTokens.GetToken(h), Hash(blobs[0])); continue; }
    Require(attrs[0].Parent.Kind == HandleKind.AssemblyDefinition && attrs[0].Constructor.Kind == HandleKind.MemberReference, "non-assembly attribute changed");
    var ctor = readers[0].GetMemberReference((MemberReferenceHandle)attrs[0].Constructor);
    var type = readers[0].GetTypeReference((TypeReferenceHandle)ctor.Parent);
    var name = readers[0].GetString(type.Namespace) + "." + readers[0].GetString(type.Name);
    string Version(int i) {
        var blob = readers[i].GetBlobReader(attrs[i].Value); Require(blob.ReadUInt16() == 1, "prolog");
        var v = blob.ReadSerializedString(); Require(v != null && blob.ReadUInt16() == 0 && blob.RemainingBytes == 0, "version encoding"); return v!;
    }
    var before = Version(0); var after = Version(1);
    Require(name == "System.Reflection.AssemblyProductAttribute" && before == readers[0].GetString(readers[0].GetAssemblyDefinition().Name) && after == revision,
        "unexpected attribute: " + name + " " + before + " -> " + after);
    changes.Add(new[] { name, before, after });
}
Require(changes.Count == 1, "expected exactly one changed attribute");
// Prove the whole referenced blob heap stayed equal, not just the decoded assembly attributes.
// The revision string is one extra blob because the assembly name is still used by other attributes.
List<string> Blobs(int i) {
    var r = readers[i]; var list = new List<string>();
    for (var h = r.GetNextHandle(default(BlobHandle)); !h.IsNil; h = r.GetNextHandle(h)) {
        var blob = r.GetBlobBytes(h); if (blob.Length > 0) list.Add(Convert.ToHexString(blob));
    } return list;
}
var heaps = new[] { Blobs(0), Blobs(1) };
var stamped = Convert.ToHexString(new byte[] { 1,0,40 }.Concat(System.Text.Encoding.ASCII.GetBytes(revision)).Concat(new byte[] { 0,0 }).ToArray());
Require(heaps[1].Count(v => v == stamped) == 1 && heaps[1].Remove(stamped), "revision heap value");
Require(heaps[0].SequenceEqual(heaps[1]), "unrelated #Blob change");
common.Add("blob", Hash(JsonSerializer.SerializeToUtf8Bytes(heaps[0])));
int methods = 0;
foreach (var h in readers[0].MethodDefinitions) {
    var rvas = readers.Select(r => r.GetMethodDefinition(h).RelativeVirtualAddress).ToArray();
    Require(rvas[0] == rvas[1], "method token/address");
    if (rvas[0] == 0) continue;
    byte[] Body(int i) => pes[i].GetSectionData(rvas[i]).GetContent(0, pes[i].GetMethodBody(rvas[i]).Size).ToArray();
    Same("body:" + MetadataTokens.GetToken(h), Body(0), Body(1)); methods++;
}
Require(methods > 0 && readers.All(r => r.GetTableRowCount(TableIndex.FieldRva) == 0 && r.ManifestResources.Count == 0), "uncompared field data or resources");
Console.WriteLine(JsonSerializer.Serialize(new { assemblies = images.Select(Hash), methods, attributes = readers[0].CustomAttributes.Count,
    changed = changes.Single(), common = Hash(JsonSerializer.SerializeToUtf8Bytes(common)) }));
