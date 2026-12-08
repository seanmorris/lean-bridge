import lean_specialized as api

wide = (1 << 130) + 7
for open_name in ("echo", "choose", "first", "duplicate"):
    assert not hasattr(api, open_name)
print(api.echo_word(2**32 - 1), api.choose_word(False, 99),
      api.first_text_word("left", 0), api.double_nat(wide),
      api.double_word(2**31 + 1), api.choose_word(True, 23), sep=",")
