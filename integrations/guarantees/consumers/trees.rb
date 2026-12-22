require "lean_bridge/recursive"

API = LeanBridge::Recursive
Check = API::Checked

def leaf(natural)
  payload = API::Scalars.new(unit: API::UNIT, bool_: true, u8: 1, u16: 1, u32: 1, u64: 1,
                            i8: 1, i16: 1, i32: 1, i64: 1, natural: natural, integer: 0,
                            f32: 0.0, f64: 0.0, text: "apple", bytes: "1".b, char_: "a",
                            word: 0, signed_word: 0)
  API::Tree::Leaf.new(payload: payload)
end

bad = API::Tree::Branch.new(children: [leaf(-1)])
issue = Check::JoinTreesInput.try_create(API.empty, bad)
raise unless issue == Check::Issue.new(:conversion, 1, nil, ["children", 0, "payload", "natural"], nil, nil)

child = leaf(42)
root = API::Tree::Branch.new(children: [child, child])
original = API.tree(root)
snapshot = Check::TreeInput.create(root)
root.children[0] = API.empty
child.payload.text.replace("edited")
copy = snapshot.call
raise unless copy == original && !copy.equal?(original)
raise if copy.children.first.equal?(child) || copy.children.first.payload.equal?(child.payload)
copy.children.first.payload.text.clear
raise unless snapshot.call == original

raise unless Check::ForestInput.try_create([child] * 262145).kind == :budget
chain = API::Spine::Leaf.new(value: 42)
130.times { chain = API::Spine::Next.new(value: chain) }
raise unless Check::SpineInput.try_create(chain).kind == :budget
raise unless Check::TreeInput.create(API.empty).call == API.empty
puts "ok"
