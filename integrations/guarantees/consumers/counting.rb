require "lean_bridge/counting"
API = LeanBridge::Counting

raise unless API.method(:numbers).parameters == [[:req, :at_error]]
begin
  API.numbers(-1)
  raise "accepted a negative Nat"
rescue RangeError
  raise unless API.counts.zero?
end
begin
  API.checked(0)
  raise "missing error at open"
rescue API::DeclaredError => error
  raise unless error.payload == "factory" && error.declaration == "Counting.checked"
end
cursor = API.checked(1)
raise unless cursor.next.zero?
begin
  cursor.next
  raise "missing failure at the second item"
rescue API::DeclaredError => error
  raise unless error.payload == "step" && error.declaration == "Counting.checkedNext"
end
cursor.close
raise unless API.counts == 10201
API.numbers(4).each { break }
raise unless API.counts == 20302
raise unless API.numbers(4).to_a == [0, 1, 2]
raise unless API.units(4).to_a == [API::UNIT, API::UNIT]
puts "ok"
