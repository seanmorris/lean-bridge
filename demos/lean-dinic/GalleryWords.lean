import Init

namespace GalleryWords

/-- Read packed little-endian UInt32 values, refusing truncated vectors. -/
def unpack (bytes : ByteArray) : Option (Array Nat) := Id.run do
  if bytes.size % 4 != 0 then return none
  let mut result := Array.emptyWithCapacity (bytes.size / 4)
  for i in [:bytes.size / 4] do
    let p := i * 4
    result := result.push (bytes[p]!.toUInt32 ||| (bytes[p+1]!.toUInt32 <<< 8) |||
      (bytes[p+2]!.toUInt32 <<< 16) ||| (bytes[p+3]!.toUInt32 <<< 24)).toNat
  return some result

/-- Copy a bounded vector of output words to a portable byte buffer. -/
def pack (values : Array Nat) : ByteArray := Id.run do
  let mut bytes := ByteArray.emptyWithCapacity (values.size * 4)
  for n in values do
    let word := n.toUInt32
    bytes := (((bytes.push word.toUInt8).push (word >>> 8).toUInt8).push
      (word >>> 16).toUInt8).push (word >>> 24).toUInt8
  return bytes

end GalleryWords
