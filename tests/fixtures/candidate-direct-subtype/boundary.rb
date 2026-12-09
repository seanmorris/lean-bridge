require "lean_bridge/structuralsubtypes"

api = LeanBridge::Structuralsubtypes
puts api.scalar((1 << 130) + 7)
begin
  api.scalar(0)
  raise "accepted zero"
rescue RangeError => error
  raise unless error.message == "arg0 was rejected by StructuralSubtypes.checkedPositive"
  puts "checkedPositive rejected zero"
end
puts api.scalar(1)
