require "lean_bridge/specialized"
api = LeanBridge::Specialized
%i[echo choose first duplicate].each { |name| raise name.to_s if api.respond_to?(name) }
wide = (1 << 130) + 7
puts [api.echo_word(2**32 - 1), api.choose_word(false, 99),
      api.first_text_word("left", 0), api.double_nat(wide),
      api.double_word(2**31 + 1), api.choose_word(true, 23)].join(",")
