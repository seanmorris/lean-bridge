require "lean_bridge/finreplies"
api = LeanBridge::Finreplies
some = api::Some
wide = 184467440737095516170
raise unless api.maybe(proc { nil }) == 28
raise unless api.maybe(proc { some.new(4) }) == 200
seen = []
raise unless api.maybe(proc { |i| seen << i; some.new(i) }) == 100
raise unless seen == [0, 1, 2, 3]
raise unless api.none0(proc { nil }) == 11
raise unless api.wide(proc { some.new(wide - 1) }) == wide
raise unless api.wide(proc { nil }) == 0
raise unless api.twice(proc { some.new(4) }, proc { |x| x + 1 }) == 101
puts "option-fin-valid:8"
