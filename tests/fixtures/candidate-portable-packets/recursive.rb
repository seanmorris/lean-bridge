require "lean_bridge/recursive"
API = LeanBridge::Recursive

def wrap(tree)
  API::Envelope.new(tree: tree, alternatives: [], fallback: nil, outcome: API::Err.new("field probe"), marker: nil)
end

def branch(children = [])
  API::Tree::Branch.new(children: children)
end

def depth(tree)
  n = 0
  until tree.children.empty?
    raise "not a single-child branch" unless tree.children.size == 1
    tree = tree.children.fetch(0)
    n += 1
  end
  n
end

if __EDGE__
  tree = 12.times.reduce(branch) { |child, _| branch([child]) }
  raise "field depth" unless depth(API.envelope(wrap(tree)).tree) == 12
  begin
    API.envelope(wrap(Object.new))
  rescue TypeError
    raise "no recovery" unless depth(API.envelope(wrap(branch)).tree) == 0
  else
    raise "accepted a non-tree in Envelope.tree"
  end
  puts "envelope-tree:0,12;recovered:0"
else
  children = [branch]
  original = wrap(branch(children))
  result = API.envelope(original)
  children.clear
  raise "reused input" if result.equal?(original) || result.tree.equal?(original.tree)
  raise "field not copied" unless depth(result.tree) == 1 && depth(original.tree) == 0
  puts "recursive-packet:2"
end
