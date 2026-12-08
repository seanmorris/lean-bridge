require "lean_bridge/finreplies"
api = LeanBridge::Finreplies
some = api::Some
def rejects(bound)
  begin
    yield
  rescue StandardError => e
    raise unless e.message.include?("callback result") && e.message.include?("Fin #{bound} bound")
    return
  end
  raise "accepted an invalid Fin #{bound} reply"
end
wide = 184467440737095516170
[5, 2**200].each do |value|
  seen = []
  rejects(5) { api.maybe(proc { |i| seen << i; some.new(i == 2 ? value : i) }) }
  raise unless seen == [0, 1, 2]
  raise unless api.maybe(proc { some.new(4) }) == 200
end
rejects(0) { api.none0(proc { some.new(0) }) }
raise unless api.none0(proc { nil }) == 11
[wide, wide + 1].each do |value|
  rejects(wide) { api.wide(proc { some.new(value) }) }
  raise unless api.wide(proc { some.new(wide - 1) }) == wide
end
after = []
second = proc { |x| after << x; x + 1 }
rejects(5) { api.twice(proc { some.new(5) }, second) }
raise unless after.empty?
raise unless api.twice(proc { some.new(4) }, second) == 101 && after == [50]
puts "option-fin-bounds:6-refused:6-recovered:continuation-suppressed"
