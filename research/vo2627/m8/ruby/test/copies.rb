# frozen_string_literal: true

# An installed Ruby caller for the 26 copied operations of M4.
# Run it as `ruby copies.rb PACKAGE_ROOT` with the gem installed.
#
# It repeats the checks of the C, Node and PHP callers, then covers what is
# Ruby's own: Integers of any size, Floats and other numbers that must not
# pass for one, string encodings, frozen values, and Symbol keys.

require_relative "check"

copies = VoGraph::Copies.new(Check.package)
used = {}
call = lambda do |operation, *arguments|
  used[operation] = true
  copies.call(operation, *arguments)
end
# After every refusal the next ordinary call must still work and leave nothing live.
Check.recover = lambda do
  Check.same(copies.call(:bare, { item: Check.rejected + 7 }), { item: Check.rejected + 7 }, "a valid call works after a refusal")
  Check.same(copies.live, 0, "nothing is live after a refusal")
end
# An operation that returns its argument: the same value comes back, twice.
echo = lambda do |operation, value|
  Check.same(call.(operation, value), value, "#{operation} returns the value it was given")
  Check.same(call.(operation, value), value, "#{operation} returns it again")
  Check.same(copies.live, 0, "#{operation} leaves nothing live")
end

leaf = ->(n) { { kind: :leaf, n: n } }
branch = ->(*trees) { { kind: :children, xs: trees } }
tip = ->(n) { { kind: :tip, n: n } }
node = ->(*items) { { kind: :node, children: { items: items } } }
nested_branch = ->(*pairs) { { kind: :branch, children: { pairs: pairs } } }
mersenne521 = 2**521 - 1

# Exact integers. Ruby's Integer has no upper limit, so every natural number
# is an Integer on both sides and nothing passes through a Float.
numbers = [
  0, 1, 2**31 - 1, 2**31, 2**32 - 1, 2**32, 2**53 + 1, 2**62 - 1, 2**62, 2**63 - 1, 2**63, 2**64 - 1, 2**64,
  2**128, mersenne521, 10**100, (2**32)**40 - 1, 2**(32 * 40)
]
numbers.each { |number| Check.same(call.(:bare, { item: number }), { item: number }, "bare copies #{number.to_s[0, 30]} exactly") }
Check.that(numbers.map { |number| call.(:bare, { item: number })[:item].class }.uniq == [Integer], "every number comes back as an Integer")
# What Ruby would accept as a number elsewhere must not pass for one here.
# Float#to_int and Rational#to_int drop a fraction, and "7" is text.
integer_like = Class.new { def to_int = 7 }.new
[-1, -2**64, 1.0, 1e3, 0.5, Float::NAN, Float::INFINITY, Rational(7, 1), Complex(7, 0), "7", "", :seven, true, false, nil, [], [1], integer_like].each do |bad|
  before = copies.calls
  Check.refused("bare with #{bad.inspect[0, 40]}", :ruby) { copies.call(:bare, { item: bad }) }
  Check.same(copies.calls, before + 1, "a number refused in Ruby reaches no native call but the recovery")
end

# Text. A Ruby String carries an encoding. UTF-8 and US-ASCII pass. The
# package itself refuses bytes that are not valid UTF-8.
texts = [
  "", "a", "\0", "a\0b", "é", "é", "\u{1F30D}", "﻿x", "line\nbreak\r\n", "tab\there",
  "\u{10FFFF}" * 3, "x" * 65_536, "10", "1e3", " padded "
]
texts.each { |text| echo.(:standard, { item: text }) }
result = call.(:standard, { item: "é" })[:item]
Check.that(result.encoding == Encoding::UTF_8 && result.valid_encoding? && !result.frozen?, "a returned String is UTF-8 and not frozen")
Check.same(call.(:standard, { item: "plain".encode(Encoding::US_ASCII) }), { item: "plain" }, "a US-ASCII String is accepted")
Check.same(call.(:standard, { item: "frozen" }), { item: "frozen" }, "a frozen String is accepted")
["\xff", "\xc0\xaf", "\xed\xa0\x80", "\xf4\x90\x80\x80", "a\xe2\x82"].each do |bytes|
  Check.refused("standard with the bytes #{bytes.unpack1('H*')}", 1) { copies.call(:standard, { item: bytes.dup.force_encoding(Encoding::UTF_8) }) }
end
# The same letter in another encoding is other bytes. The client refuses it and converts nothing.
["é".encode(Encoding::ISO_8859_1), "é".encode(Encoding::UTF_16LE), "é".b, "a".b, "a".encode(Encoding::UTF_16LE)].each do |other|
  Check.refused("standard with a String in #{other.encoding}", :ruby) { copies.call(:standard, { item: other }) }
end
[7, 1.5, true, nil, :text, ["a"], Object.new].each do |bad|
  Check.refused("standard with #{bad.class}", :ruby) { copies.call(:standard, { item: bad }) }
end

# Records, aliases and the phantom record.
%i[bare first second width3 width4].each do |operation|
  echo.(operation, { item: mersenne521 })
  echo.(operation, { item: 0 })
end
echo.(:nested_box, { item: { item: 2**53 + 1 } })
echo.(:phantom, { count: 2**64 })
Check.same(call.(:ordered, [5, "x\0"], ["y", 2**64]), [[5, "x\0"], ["y", 2**64]], "ordered returns both pairs in order")
Check.same(call.(:repeated, { item: 1 }, { item: 2 }), [{ item: 1 }, { item: 2 }], "repeated returns both arguments")
Check.same(call.(:repeated, { item: 3 }, { item: 3 }), [{ item: 3 }, { item: 3 }], "repeated keeps equal arguments apart")
Check.same(call.(:swap_aliases, [{ item: 1 }, { item: 2 }], [{ item: 3 }, { item: 4 }]), [{ item: 3 }, { item: 4 }], "swap_aliases returns its second argument")
# Keys may come in any order. The result uses the declared order.
Check.same(call.(:checked, { count: 2, item: 9 }).keys, %i[item count], "a record accepts its keys in any order")
# Frozen input is read and never changed.
frozen = { item: mersenne521, count: 1 }.freeze
Check.same(call.(:checked, frozen), { item: mersenne521, count: 1 }, "a frozen Hash is accepted")

# Checked records: Lean refuses a zero count at either input.
echo.(:checked, { item: mersenne521, count: 1 })
Check.same(call.(:twice, { item: 1, count: 2 }, { item: 3, count: 4 }), [{ item: 1, count: 2 }, { item: 3, count: 4 }], "twice returns both records")
Check.same(call.(:result_only, 3), [{ item: 3, count: 3 }], "result_only builds a record from a positive number")
Check.same(call.(:result_only, mersenne521), [{ item: mersenne521, count: mersenne521 }], "result_only copies a large number twice")
Check.same(call.(:result_only, 0), nil, "result_only gives none for zero")
Check.refused("checked with a zero count", 4) { copies.call(:checked, { item: 1, count: 0 }) }
Check.refused("twice with a zero count first", 4) { copies.call(:twice, { item: 1, count: 0 }, { item: 1, count: 1 }) }
Check.refused("twice with a zero count second", 4) { copies.call(:twice, { item: 1, count: 1 }, { item: 1, count: 0 }) }

# Recursive values.
tree = branch.(leaf.(1), branch.(), branch.(leaf.(mersenne521), leaf.(0)))
echo.(:tree, tree)
echo.(:tree, leaf.(0))
echo.(:box, { item: tree })
echo.(:outline, node.(tip.(1), node.(), node.(tip.(2**64))))
# Plain entries keep their order and may repeat a key, including numeric text.
pairs = [["10", leaf.(1)], ["2", tree], ["10", leaf.(3)], ["", leaf.(4)], ["\0", leaf.(5)], ["010", leaf.(6)], ["1e1", leaf.(7)]]
echo.(:entries, { pairs: pairs })
echo.(:entries, { pairs: [] })
echo.(:nested, nested_branch.(["b", nested_branch.(["k", leaf.(1)])], ["a", leaf.(2)], ["b", leaf.(3)]))
# An option is nil for none and a one-element Array for some.
chain = lambda do |links, item|
  links.times.reduce({ item: item, tail: nil }) { |value, _| { item: item, tail: [value] } }
end
[0, 1, 5, 16].each do |links|
  echo.(:nat_chain, chain.(links, mersenne521))
  echo.(:direct_chain, chain.(links, links))
  echo.(:text_chain, chain.(links, "\u{1F30D}\0"))
end
echo.(:both, { next: [{ next: [{ next: nil }] }] })
echo.(:left, { value: 7, next: [{ next: [{ value: 8, next: nil }] }] })
echo.(:right, { next: [{ value: 9, next: [{ next: nil }] }] })
echo.(:inherited, { to_parent: { payload: 1 }, next: [{ to_parent: { payload: mersenne521 }, next: nil }] })

# Malformed values are refused in Ruby, before any native call.
malformed = {
  "a record given as a String" => [:bare, "x"],
  "a record given as a Struct" => [:bare, Struct.new(:item).new(1)],
  "a record with a missing key" => [:checked, { item: 1 }],
  "a record with an extra key" => [:bare, { item: 1, more: 2 }],
  "a record with a misspelled key" => [:bare, { Item: 1 }],
  "a record with String keys" => [:bare, { "item" => 1 }],
  "a record given as an Array" => [:bare, [1]],
  "a variant without a kind" => [:tree, { n: 1 }],
  "a variant with an unknown kind" => [:tree, { kind: :twig, n: 1 }],
  "a variant with a String kind" => [:tree, { kind: "leaf", n: 1 }],
  "a variant with a numeric kind" => [:tree, { kind: 0, n: 1 }],
  "a variant with the other case's key" => [:tree, { kind: :leaf, xs: [] }],
  "a variant with both keys" => [:tree, { kind: :leaf, n: 1, xs: [] }],
  "an array given as a Hash" => [:tree, { kind: :children, xs: { a: leaf.(1) } }],
  "an array given as a number" => [:tree, { kind: :children, xs: 3 }],
  "an array given as an Enumerator" => [:tree, { kind: :children, xs: [leaf.(1)].each }],
  "an option given as false" => [:nat_chain, { item: 1, tail: false }],
  "an option given as an empty Array" => [:nat_chain, { item: 1, tail: [] }],
  "an option given as a two-element Array" => [:nat_chain, { item: 1, tail: [1, 2] }],
  "an option given as a bare value" => [:nat_chain, { item: 1, tail: { item: 1, tail: nil } }],
  "a pair with one item" => [:entries, { pairs: [["k"]] }],
  "a pair with three items" => [:entries, { pairs: [["k", leaf.(1), 2]] }],
  "a pair given as a Hash" => [:entries, { pairs: [{ key: "k", value: leaf.(1) }] }],
  "a numeric key in a pair" => [:entries, { pairs: [[10, leaf.(1)]] }],
  "a Symbol key in a pair" => [:entries, { pairs: [[:k, leaf.(1)]] }],
  "a deep malformed leaf" => [:box, { item: branch.(branch.(leaf.(-1))) }]
}
malformed.each do |label, (operation, value)|
  before = copies.calls
  Check.refused(label, :ruby) { copies.call(operation, value) }
  Check.same(copies.calls, before + 1, "#{label} reaches no native call but the recovery")
end
Check.refused("an unknown operation", :ruby) { copies.call(:no_such, 1) }
Check.refused("an operation named by a String", :ruby) { copies.call("bare", { item: 1 }) }
Check.refused("too few arguments", :ruby) { copies.call(:ordered, [1, "x"]) }
Check.refused("too many arguments", :ruby) { copies.call(:bare, { item: 1 }, { item: 2 }) }
# A Ruby value can contain itself. It is refused, not followed forever.
loop_value = { item: 1, tail: [] }
loop_value[:tail] << loop_value
Check.refused("a value that contains itself", :ruby) { copies.call(:nat_chain, loop_value) }

# The depth limit is the package's, found here by search.
path = ->(steps, step, last) { steps.times.reduce(last) { |value, _| step.(value) } }
deep = {
  tree: ->(steps) { path.(steps, ->(v) { branch.(v) }, leaf.(7)) },
  box: ->(steps) { { item: path.(steps, ->(v) { branch.(v) }, leaf.(7)) } },
  entries: ->(steps) { { pairs: [["k", path.(steps, ->(v) { branch.(v) }, leaf.(7))]] } },
  outline: ->(steps) { path.(steps, ->(v) { node.(v) }, tip.(7)) },
  nested: ->(steps) { path.(steps, ->(v) { nested_branch.(["k", v]) }, leaf.(7)) },
  nat_chain: ->(steps) { chain.(steps, 7) },
  text_chain: ->(steps) { chain.(steps, "k") },
  both: ->(steps) { path.(steps, ->(v) { { next: [v] } }, { next: nil }) },
  inherited: ->(steps) { path.(steps, ->(v) { { to_parent: { payload: 7 }, next: [v] } }, { to_parent: { payload: 7 }, next: nil }) }
}
depth = {}
deep.each do |operation, build|
  accepts = lambda do |steps|
    copies.call(operation, build.(steps)) == build.(steps)
  rescue VoGraph::Refused
    false
  end
  most = Check.largest(4096, &accepts)
  depth[operation] = most
  Check.refused("#{operation} one step deeper", 2) { copies.call(operation, build.(most + 1)) }
  Check.that(accepts.(most), "#{operation} copies its deepest value after a refusal")
  # Far past the limit the Ruby layer stops walking before the package is asked.
  Check.refused("#{operation} at 5,000 steps", :ruby) { copies.call(operation, build.(5000)) }
end

# Width and size: the lines the C and Node callers found.
wide = ->(count) { { kind: :children, xs: Array.new(count) { leaf.(7) } } }
Check.same(call.(:tree, wide.(65_535))[:xs].size, 65_535, "tree copies 65,535 leaves")
Check.refused("tree with 65,536 leaves", 2) { copies.call(:tree, wide.(65_536)) }
Check.same(call.(:standard, { item: "x" * 8_388_536 })[:item].bytesize, 8_388_536, "standard copies a text of 8,388,536 bytes")
Check.refused("a text one byte longer", 2) { copies.call(:standard, { item: "x" * 8_388_537 }) }

# A failed allocation leaves nothing behind.
small = branch.(leaf.(1), leaf.(mersenne521))
requests = 0
loop do
  Check.that(requests < 64, "the allocation sweep ends")
  copies.fail_after(requests)
  begin
    result = copies.call(:tree, small)
    copies.fail_after(nil)
    Check.same(result, small, "the tree is copied once no allocation fails")
    break
  rescue VoGraph::Refused => e
    copies.fail_after(nil)
    Check.same(e.status, 3, "a failed allocation is reported as one")
    Check.same(copies.live, 0, "a failed allocation leaves nothing live")
    Check.count_refusal(:native)
    Check.recover.call
  end
  requests += 1
end

Check.same(used.keys.sort, copies.operations.first(26).sort, "all 26 copy operations were called")
Check.same(copies.live, 0, "nothing is live at the end")
Check.report("copies", operations: used.size, depth: depth, allocations: requests, live: copies.live)
