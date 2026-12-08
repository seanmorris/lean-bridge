require 'lean_bridge/structured'
api = LeanBridge::Structured
[0, (1 << 130) + 7].each do |n|
  tree = api::Tree::Branch.new(children: [api::Tree::Leaf.new(value: n)])
  seen = []
  result = api.call_recursive(tree) do |value|
    seen << value.children.fetch(0).value
    api::Tree::Branch.new(children: [value, api::Tree::Leaf.new(value: seen.last + 1)])
  end
  raise 'callback input mismatch' unless seen == [n]
  puts [seen.first, result.children.fetch(0).children.fetch(0).value, result.children.fetch(1).value].join(',')
end
