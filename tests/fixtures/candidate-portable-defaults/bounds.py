from lean_defaults import Some, character, maybe, natural, present, text, word

large = (1 << 160) + 1
assert present() == Some(9) and present(None) is None and maybe(Some(0)) == Some(0)
assert text("") == "" and character("🌱") == "🌱"
assert word(0) == 0 and natural(large) == large and natural(0) == 0
print(natural(), natural(large), word(), sep="\n")
