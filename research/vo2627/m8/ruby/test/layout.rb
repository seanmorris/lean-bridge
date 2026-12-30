# frozen_string_literal: true

# A source check on what the client reads from the installed headers.
# Run it as `ruby layout.rb PACKAGE_ROOT` with the gem installed.
#
# The client works out every struct layout itself, by the C rules for
# x86-64. The package ships metadata/sizes.txt: the size, alignment and
# field offsets its C compiler measured. This compares the two for every
# type, so a header the client read differently cannot pass unnoticed.

require_relative "check"

package = Check.package
schema = package.schema
rows = File.readlines(File.join(package.root, "metadata/sizes.txt"), chomp: true).reject(&:empty?)
fields = 0
rows.each do |row|
  name, size, align, *entries = row.split
  type = schema.types.fetch(name)
  Check.same(type.size, size.to_i, "#{name} has the measured size")
  Check.same(type.align, align.to_i, "#{name} has the measured alignment")
  entries.each do |entry|
    path, offset = entry.split("=")
    steps = path.split(".")
    # A path such as cases.leaf.n walks into the union and its case.
    members = type.fields
    found = { "_bridge_owner" => 0, "_bridge_release" => 8 }[path]
    until steps.empty? || found
      field = members.find { |member| member.name == steps.first }
      steps.shift
      if field.cases
        members = field.cases.find { |label, _| label == steps.first }[1]
        steps.shift
      else
        found = field.offset
      end
    end
    Check.same(found, offset.to_i, "#{name}.#{path} is at the measured offset")
    fields += 1
  end
end
Check.same(schema.types.size, rows.size, "the client read exactly the measured types")
# Every operation the header declares is bound by name in the loaded library.
schema.operations.each_value do |operation|
  Check.that(package.function(:copies, operation[:symbol], operation[:parameters].size + 1).is_a?(Fiddle::Function), "#{operation[:symbol]} is bound")
  Check.that((operation[:parameters] + [operation[:result]]).all? { |type| schema.types.key?(type) }, "#{operation[:symbol]} uses known types")
end
missing = begin
  package.function(:copies, "probe_no_such_function", 0)
rescue Fiddle::DLError
  :refused
end
Check.same(missing, :refused, "a function the library lacks is refused")
identities = package.runtime_identities
Check.that(identities[:copies] == identities[:views] && !identities[:copies].zero?, "both libraries use one Lean runtime")
Check.report("layout", types: rows.size, fields: fields, operations: schema.operations.size, kinds: schema.types.values.map { |type| type.kind.to_s }.tally.sort.to_h)
