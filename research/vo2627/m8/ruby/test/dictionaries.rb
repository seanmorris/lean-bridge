# frozen_string_literal: true

# An installed Ruby caller for the dictionary operations of M5.
# Run it as `ruby dictionaries.rb PACKAGE_ROOT` with the gem installed.
#
# hash_trees, entry_trees and nested_trees take pairs with unique keys and
# return them in canonical order, by Unicode scalar value. entries and nested
# are the unselected copies: they keep order and repeated keys. bad_entries
# and bad_nested produce a duplicate inside Lean and must be refused on the
# way out.
#
# The second half is about Ruby's Hash. It keeps a String key as it is, so
# the hazards differ from PHP's and JavaScript's: encodings, Symbols, and
# what a Hash does with a repeated key.

require_relative "check"

copies = VoGraph::Copies.new(Check.package)
Check.recover = lambda do
  Check.same(copies.call(:hash_trees, { pairs: [] }), { pairs: [] }, "a valid call works after a refusal")
  Check.same(copies.live, 0, "nothing is live after a refusal")
end
leaf = ->(n) { { kind: :leaf, n: n } }
nested_branch = ->(*pairs) { { kind: :branch, children: { pairs: pairs } } }

# Keys that PHP, JavaScript or a careless host would confuse.
keys = [
  "", "\0", "0", "00", "007", "10", "2", "-0", "-1", "1e3", "1.0", " 1", "9223372036854775807",
  "9223372036854775808", "__proto__", "constructor", "é", "é", "", "\u{10000}", "true", "null"
]
# Ruby compares Strings byte by byte, and UTF-8 keeps scalar order in its bytes.
canonical = keys.sort
Check.same(keys.uniq.size, keys.size, "the test keys are distinct")
Check.that(canonical != keys, "the test keys are not given in canonical order")
Check.that(canonical.index("") < canonical.index("\u{10000}"), "U+E000 sorts before U+10000, as scalar order requires")
big = 2**64
pairs_of = ->(order) { order.map { |key| [key, { kind: :children, xs: [leaf.(key.bytesize), leaf.(big)] }] } }
expected = { pairs: pairs_of.(canonical) }

%i[hash_trees entry_trees].each do |operation|
  # Any input order gives the canonical order, with each value still under its key.
  [keys, keys.reverse, canonical, keys.rotate(7), keys.shuffle(random: Random.new(7))].each do |order|
    Check.same(copies.call(operation, { pairs: pairs_of.(order) }), expected, "#{operation} returns canonical order")
  end
  Check.same(copies.call(operation, { pairs: [] }), { pairs: [] }, "#{operation} copies an empty dictionary")
  Check.same(copies.call(operation, { pairs: [["only", leaf.(1)]] }), { pairs: [["only", leaf.(1)]] }, "#{operation} copies one pair")
  Check.same(copies.live, 0, "#{operation} leaves nothing live")
  # A repeated key is refused by Lean. Keys that only look alike are different keys.
  [%w[a a], %w[10 2 10], ["", ""], ["\0", "\0"], ["é", "x", "é"]].each do |repeated|
    Check.refused("#{operation} with a repeated key", 4) { copies.call(operation, { pairs: pairs_of.(repeated) }) }
  end
  [%w[10 010], %w[1 1.0], ["é", "é"], %w[a A], %w[0 -0]].each do |distinct|
    Check.same(copies.call(operation, { pairs: pairs_of.(distinct) })[:pairs].size, 2, "#{operation} keeps keys that only look alike")
  end
  # A key is a String. Ruby refuses anything else before Lean is asked.
  [10, 1.5, true, nil, :key, ["k"]].each do |bad|
    Check.refused("#{operation} with a key of class #{bad.class}", :ruby) { copies.call(operation, { pairs: [[bad, leaf.(1)]] }) }
  end
  Check.refused("#{operation} with a key that is not UTF-8", 1) { copies.call(operation, { pairs: [["\xed\xa0\x80", leaf.(1)]] }) }
  # An allocation failure during the copy leaves nothing behind.
  copies.fail_after(1)
  Check.refused("#{operation} with a failed allocation", 3) do
    copies.call(operation, { pairs: pairs_of.(keys) })
  ensure
    copies.fail_after(nil)
  end
end

# The unselected copy keeps what it was given, repeated keys and all.
plain = { pairs: pairs_of.(["10", "2", "10", "", "2"]) }
Check.same(copies.call(:entries, plain), plain, "entries keeps order and repeated keys")

# Nested dictionaries are canonical at every branch.
inner = ->(order) { nested_branch.(*order.map { |key| [key, leaf.(key.bytesize)] }) }
nested = nested_branch.(["b", inner.(["2", "10", ""])], ["a", leaf.(big)], ["c", inner.(keys.reverse)])
nested_expected = nested_branch.(["a", leaf.(big)], ["b", inner.(["", "10", "2"])], ["c", inner.(canonical)])
Check.same(copies.call(:nested_trees, nested), nested_expected, "nested_trees returns canonical order at every branch")
Check.same(copies.call(:nested, nested), nested, "nested keeps the order it was given")
Check.same(copies.call(:nested_trees, leaf.(7)), leaf.(7), "nested_trees copies a leaf")
Check.refused("nested_trees with a repeated key at the root", 4) { copies.call(:nested_trees, nested_branch.(["a", leaf.(1)], ["a", leaf.(2)])) }
Check.refused("nested_trees with a repeated key in a branch", 4) { copies.call(:nested_trees, nested_branch.(["a", inner.(%w[k k])])) }
Check.same(copies.call(:nested, nested_branch.(["a", inner.(%w[k k])])), nested_branch.(["a", inner.(%w[k k])]), "nested accepts the same repeated key")
# Lean builds these two results with a duplicate. The package must not hand them out.
Check.refused("bad_entries", 4) { copies.call(:bad_entries, { pairs: pairs_of.(%w[a b]) }) }
Check.refused("bad_nested", 4) { copies.call(:bad_nested, nested) }

# What a Ruby Hash does with these keys.
result = copies.call(:entry_trees, { pairs: pairs_of.(keys) })
hash = result[:pairs].to_h
Check.same(hash.keys, canonical, "a Hash keeps every key as the String it was, in the order returned")
Check.that(hash.keys.all? { |key| key.encoding == Encoding::UTF_8 }, "every key is tagged UTF-8")
Check.same(hash.keys.sort, canonical, "sorting the keys gives the canonical order again")
Check.that(!hash.key?(10) && !hash.key?(:"10") && hash.key?("10"), "the key \"10\" is neither the Integer 10 nor a Symbol")
# A String with the same letters in another encoding is another key.
Check.that(hash.key?("10".b) && hash.key?("10".encode(Encoding::US_ASCII)), "an ASCII key is found whatever its encoding tag")
Check.that(hash.key?("é") && !hash.key?("é".b) && !hash.key?("é".encode(Encoding::ISO_8859_1)), "a key with an accent is found only as UTF-8")
# Unicode normalization would merge two of the keys. The package never normalizes.
Check.same(hash.keys.map { |key| key.unicode_normalize(:nfc) }.uniq.size, keys.size - 1, "normalizing the keys in Ruby would merge two of them")
# A Hash holds a key once, so plain pairs with a repeated key do not fit in one.
repeated = copies.call(:entries, plain)[:pairs]
Check.same([repeated.size, repeated.to_h.size], [5, 3], "a Hash keeps three of five pairs when keys repeat")
# Pairs rebuilt from the Hash round-trip exactly.
Check.same(copies.call(:entry_trees, { pairs: hash.to_a }), expected, "pairs rebuilt from a Hash round-trip exactly")
Check.same(copies.call(:entry_trees, { pairs: hash.to_a.reverse }), expected, "in any order")
# A Hash is not a dictionary argument. The client takes pairs only.
Check.refused("a Hash given where pairs are expected", :ruby) { copies.call(:entry_trees, { pairs: hash }) }
Check.refused("pairs with Symbol keys", :ruby) { copies.call(:entry_trees, { pairs: hash.transform_keys(&:to_sym).to_a }) }

Check.same(copies.live, 0, "nothing is live at the end")
Check.report("dictionaries", keys: keys.size, live: copies.live)
