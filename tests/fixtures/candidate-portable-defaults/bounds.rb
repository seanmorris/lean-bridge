require "lean_bridge/defaults"

api = LeanBridge::Defaults
large = (1 << 160) + 1
raise unless api.present == api::Some.new(9) && api.present(nil).nil? && api.maybe(api::Some.new(0)) == api::Some.new(0)
raise unless api.text("") == "" && api.character("🌱") == "🌱"
raise unless api.word(0) == 0 && api.natural(large) == large && api.natural(0) == 0
puts api.natural, api.natural(large), api.word
