require "lean_bridge/native_fin"

api = LeanBridge::NativeFin
10.times { |i| raise RangeError, i.to_s unless api.mirror(i) == 9 - i }
wide = 1 << 70
puts ["direct-fin:", api.only(0), api.wrap(14), api.succ_huge(wide - 1), api.label(11, 3, "slot")].join(" ")
