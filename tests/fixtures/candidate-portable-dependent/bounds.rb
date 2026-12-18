# Exercise the installed gem without converting its bound to a machine word.
require "lean_bridge/dependentfin"

api = LeanBridge::Dependentfin
n = 1 << 130
puts api.mirror(n + 1, n)
begin
  api.label(n, n, n, "edge")
  raise "accepted the live bound"
rescue RangeError => error
  puts error.message
end
puts api.label(n, n + 1, n, "edge")
