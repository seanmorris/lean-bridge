# frozen_string_literal: true

# A Ruby client for one installed M4 to M6 package, through Fiddle.
#
# It binds nothing at build time. Given the directory of an installed package
# it reads the C headers there, works out every struct layout, loads the
# shared libraries, and converts values by the field names of the C types.
#
#   package = VoGraph::Package.new("/path/to/package")
#   copies  = VoGraph::Copies.new(package)
#   copies.call(:tree, { kind: :leaf, n: 2**70 })   # => { kind: :leaf, n: 2**70 }
#
# How Ruby values map to Lean values:
#
#   natural number   Integer, zero or more, of any size
#   text             String in UTF-8
#   array or list    Array
#   option           nil for none, [value] for some
#   pair             [first, second]
#   record           Hash with one Symbol key per field
#   variant          Hash with :kind and the fields of that case
#
# The libraries are never unloaded. The Lean runtime keeps a thread, and
# unmapping its code while the process lives can end the process with a
# signal.

require "fiddle"
require "rbconfig"

module VoGraph
  VERSION = "0.1.0"

  # The package refused a call. +status+ is its status code.
  class Refused < StandardError
    attr_reader :status, :operation

    def initialize(status, operation)
      @status = status
      @operation = operation
      super("#{operation} was refused with status #{status}")
    end
  end

  # A context was used from another thread or process than the one that opened it.
  class IsolationError < StandardError; end

  # The C types of one installed package, read from its headers.
  class Schema
    Field = Struct.new(:name, :type, :pointer, :offset, :cases)
    Type = Struct.new(:name, :fields, :size, :align, :kind)
    PRIMITIVES = { "uint8_t" => [1, 1], "uint32_t" => [4, 4], "size_t" => [8, 8], "char" => [1, 1] }.freeze
    BRIDGE = 16 # every struct starts with an owner pointer and a release function

    attr_reader :types, :operations, :constants

    def initialize(include_directory)
      @types = {}
      @constants = {}
      source = %w[probe-graph-types.h probe-graph.h probe.h views.h].to_h do |name|
        [name, File.read(File.join(include_directory, name), encoding: "UTF-8")]
      end
      source.each_value { |text| text.scan(/^#define (\w+) "?([0-9a-fu]+)"?$/) { |name, value| @constants[name] = value } }
      parse_types(source.fetch("probe-graph-types.h"))
      @types.each_value { |type| measure(type) }
      @operations = source.fetch("probe-graph.h").scan(/^uint32_t (probe_(\w+)_graph)\((.*)\);$/).to_h do |symbol, name, parameters|
        names = parameters.split(", ").map { |parameter| parameter[/(\w+) \*\w+$/, 1] }
        [name.to_sym, { symbol: symbol, parameters: names[0...-1], result: names.last }]
      end
    end

    private

    # Struct definitions, with the inline helper functions between them skipped.
    def parse_types(text)
      lines = text.lines.map(&:chomp)
      index = 0
      while index < lines.size
        if (name = lines[index][/^struct (\w+) \{$/, 1])
          fields, index = parse_fields(lines, index + 1)
          raise "#{name} does not start with the bridge fields" unless fields.shift(2).map(&:name) == %w[_bridge_owner _bridge_release]

          @types[name] = Type.new(name, fields)
        end
        index += 1
      end
    end

    # Fields up to the closing brace. Returns them with the index of that brace.
    def parse_fields(lines, index)
      fields = []
      loop do
        line = lines[index].strip
        case line
        when /^\}/ then return [fields, index]
        when "void *_bridge_owner;", "void (*_bridge_release)(void *owner);"
          fields << Field.new(line[/(_bridge_\w+)/, 1], "pointer", true)
        when "union {"
          cases = []
          index += 1
          while lines[index].strip == "struct {"
            members, index = parse_fields(lines, index + 1)
            cases << [lines[index][/\} (\w+);/, 1], members]
            index += 1
          end
          fields << Field.new(lines[index][/\} (\w+);/, 1], "union", false, nil, cases)
        when /^(const )?(\w+) (\*)?(\w+);$/
          fields << Field.new(Regexp.last_match(4), Regexp.last_match(2), !Regexp.last_match(3).nil?)
        else raise "Unread declaration: #{line}"
        end
        index += 1
      end
    end

    def extent(field)
      return [8, 8] if field.pointer
      return PRIMITIVES.fetch(field.type) if PRIMITIVES.key?(field.type)

      type = measure(@types.fetch(field.type))
      [type.size, type.align]
    end

    # Offsets by the C rules for x86-64: each field at the next multiple of its alignment.
    def arrange(fields, start)
      fields.reduce(start) do |at, field|
        if field.cases
          field.offset = (at + 7) / 8 * 8
          ends = field.cases.map { |_, members| arrange(members, field.offset) }
          next (ends.max + 7) / 8 * 8
        end
        size, align = extent(field)
        field.offset = (at + align - 1) / align * align
        field.offset + size
      end
    end

    def measure(type)
      return type if type.size

      type.size = (arrange(type.fields, BRIDGE) + 7) / 8 * 8
      type.align = 8
      names = type.fields.map(&:name)
      type.kind =
        if names == %w[data length] then { "uint32_t" => :nat, "char" => :string }.fetch(type.fields[0].type, :array)
        elsif names == %w[has_value value] then :option
        elsif names == %w[fst snd] then :pair
        elsif names == %w[kind cases] then :variant
        else :record
        end
      type
    end
  end

  # Conversion between Ruby values and the memory of one call.
  class Memory
    DEPTH = 1000

    def initialize(schema)
      @schema = schema
      @blocks = []
    end

    # Memory the package will read during one call. Freed by #release.
    def block(bytes)
      pointer = Fiddle::Pointer.malloc([bytes.bytesize, 1].max, Fiddle::RUBY_FREE)
      pointer[0, bytes.bytesize] = bytes unless bytes.empty?
      @blocks << pointer
      pointer
    end

    def zeroed(type_name)
      type = @schema.types.fetch(type_name)
      bytes = "\0".b * type.size
      # The headers initialize a variant with no case selected.
      bytes[type.fields[0].offset, 4] = [0xffffffff].pack("V") if type.kind == :variant
      [block(bytes), bytes]
    end

    def release
      @blocks.each(&:call_free)
      @blocks.clear
    end

    # The bytes of one value of the named C type.
    def encode(type_name, value, path = "value", depth = 0)
      raise ArgumentError, "#{path} is nested more than #{DEPTH} levels deep" if depth > DEPTH

      type = @schema.types.fetch(type_name)
      bytes = "\0".b * type.size
      case type.kind
      when :nat then bytes[16, 16] = spread(nat(value, path), 4)
      when :string then bytes[16, 16] = spread(text(value, path), 1)
      when :array
        raise TypeError, "#{path} must be an Array, not #{value.class}" unless value.instance_of?(Array)

        element = type.fields[0].type
        joined = value.each_with_index.map { |item, index| encode(element, item, "#{path}[#{index}]", depth + 1) }.join
        bytes[16, 16] = [value.empty? ? 0 : block(joined).to_i, value.size].pack("QQ")
      when :option
        unless value.nil?
          raise TypeError, "#{path} must be nil or a one-element Array, not #{value.inspect[0, 40]}" unless value.instance_of?(Array) && value.size == 1

          bytes[type.fields[0].offset, 1] = "\x01".b
          place(bytes, type.fields[1], value[0], "#{path}[0]", depth)
        end
      when :pair
        raise TypeError, "#{path} must be a two-element Array, not #{value.inspect[0, 40]}" unless value.instance_of?(Array) && value.size == 2

        type.fields.each_with_index { |field, index| place(bytes, field, value[index], "#{path}[#{index}]", depth) }
      when :variant
        selector, union = type.fields
        raise TypeError, "#{path} must be a Hash with :kind, not #{value.inspect[0, 40]}" unless value.instance_of?(Hash) && value[:kind].instance_of?(Symbol)

        tag = union.cases.index { |name, _| name.to_sym == value[:kind] }
        raise ArgumentError, "#{path} has the unknown kind #{value[:kind].inspect}" unless tag

        bytes[selector.offset, 4] = [tag].pack("V")
        members = union.cases[tag][1]
        exact(value, [:kind, *members.map { |field| field.name.to_sym }], path)
        members.each { |field| place(bytes, field, value[field.name.to_sym], "#{path}.#{field.name}", depth) }
      else
        raise TypeError, "#{path} must be a Hash, not #{value.class}" unless value.instance_of?(Hash)

        exact(value, type.fields.map { |field| field.name.to_sym }, path)
        type.fields.each { |field| place(bytes, field, value[field.name.to_sym], "#{path}.#{field.name}", depth) }
      end
      bytes
    end

    # The Ruby value of the named C type at +offset+ in +bytes+.
    def decode(type_name, bytes, offset = 0)
      type = @schema.types.fetch(type_name)
      case type.kind
      when :nat
        address, length = bytes[offset + 16, 16].unpack("QQ")
        length.zero? ? 0 : Fiddle::Pointer.new(address)[0, length * 4].reverse.unpack1("H*").to_i(16)
      when :string
        address, length = bytes[offset + 16, 16].unpack("QQ")
        (length.zero? ? +"" : Fiddle::Pointer.new(address)[0, length]).force_encoding(Encoding::UTF_8)
      when :array
        address, length = bytes[offset + 16, 16].unpack("QQ")
        element = type.fields[0].type
        size = @schema.types.fetch(element).size
        items = length.zero? ? "" : Fiddle::Pointer.new(address)[0, length * size]
        Array.new(length) { |index| decode(element, items, index * size) }
      when :option
        bytes.getbyte(offset + type.fields[0].offset).zero? ? nil : [take(bytes, offset, type.fields[1])]
      when :pair then type.fields.map { |field| take(bytes, offset, field) }
      when :variant
        selector, union = type.fields
        name, members = union.cases.fetch(bytes[offset + selector.offset, 4].unpack1("V"))
        members.to_h { |field| [field.name.to_sym, take(bytes, offset, field)] }.then { |fields| { kind: name.to_sym }.merge(fields) }
      else type.fields.to_h { |field| [field.name.to_sym, take(bytes, offset, field)] }
      end
    end

    # Release what the package allocated for a result, as the header's clear helper does.
    def clear(pointer)
      owner, release = pointer[0, 16].unpack("QQ")
      return if release.zero?

      pointer[0, 16] = "\0".b * 16
      Fiddle::Function.new(Fiddle::Pointer.new(release), [Fiddle::TYPE_VOIDP], Fiddle::TYPE_VOID, need_gvl: true).call(owner)
    end

    private

    def exact(value, keys, path)
      return if value.keys.sort == keys.sort

      raise ArgumentError, "#{path} must have exactly the keys #{keys.inspect}, not #{value.keys.inspect[0, 80]}"
    end

    def place(bytes, field, value, path, depth)
      if field.pointer
        bytes[field.offset, 8] = [block(encode(field.type, value, path, depth + 1)).to_i].pack("Q")
      else
        inner = encode(field.type, value, path, depth + 1)
        bytes[field.offset, inner.bytesize] = inner
      end
    end

    def take(bytes, offset, field)
      return decode(field.type, bytes, offset + field.offset) unless field.pointer

      target = @schema.types.fetch(field.type)
      decode(field.type, Fiddle::Pointer.new(bytes[offset + field.offset, 8].unpack1("Q"))[0, target.size])
    end

    def spread(content, width)
      [content.empty? ? 0 : block(content).to_i, content.bytesize / width].pack("QQ")
    end

    # Limbs of 32 bits, least significant first. Only an Integer is a number
    # here: Float#to_int would drop a fraction without a word.
    def nat(value, path)
      raise TypeError, "#{path} must be an Integer, not #{value.class}" unless value.is_a?(Integer)
      raise ArgumentError, "#{path} must not be negative" if value.negative?
      return "".b if value.zero?

      hex = value.to_s(16)
      [hex.rjust((hex.size + 7) / 8 * 8, "0")].pack("H*").reverse
    end

    def text(value, path)
      raise TypeError, "#{path} must be a String, not #{value.class}" unless value.is_a?(String)
      unless [Encoding::UTF_8, Encoding::US_ASCII].include?(value.encoding)
        raise ArgumentError, "#{path} must be in UTF-8, not #{value.encoding}"
      end

      # The package checks that the bytes are valid UTF-8.
      value.b
    end
  end

  # One installed package: its schema and its loaded libraries.
  class Package
    VOID_POINTER = Fiddle::TYPE_VOIDP
    WORD = Fiddle::TYPE_SIZE_T
    FLAGS = Fiddle::RTLD_NOW | Fiddle::RTLD_GLOBAL

    attr_reader :root, :schema, :order

    # +order+ names which library loads first: [:copies, :views] or the reverse.
    def initialize(root, order: %i[copies views])
      unless RbConfig::CONFIG["host_cpu"] == "x86_64" && RbConfig::CONFIG["host_os"].include?("linux") && Fiddle::SIZEOF_VOIDP == 8
        raise NotImplementedError, "This client passes View tokens by the x86-64 System V convention on Linux"
      end
      raise ArgumentError, "order must name :copies and :views once each" unless order.sort == %i[copies views]

      @root = File.realpath(root)
      @order = order
      @schema = Schema.new(File.join(@root, "include"))
      # The handles are kept for the life of the process and never closed.
      @handles = order.to_h { |name| [name, Fiddle::Handle.new(File.join(@root, "lib", "libvo_#{name}.so"), FLAGS)] }
      @handles.each_value(&:disable_close)
      @functions = {}
    end

    def constant(name)
      @schema.constants.fetch(name)
    end

    # A constant as a C string. Keep the returned pointer until the call is over.
    def c_string(name)
      text = constant(name)
      Fiddle::Pointer.malloc(text.bytesize + 1, Fiddle::RUBY_FREE).tap { |pointer| pointer[0, text.bytesize + 1] = "#{text}\0" }
    end

    # A C function. Words are pointers and integers. Every call holds the VM lock.
    def function(library, symbol, words, result = Fiddle::TYPE_INT)
      @functions[symbol] ||= Fiddle::Function.new(@handles.fetch(library)[symbol], [WORD] * words, result, need_gvl: true)
    end

    # A C function that takes View tokens by value. A token is 32 bytes, which
    # the x86-64 convention passes on the stack. Six words fill the registers,
    # so the eight-byte words after them land on the stack where the token goes.
    def token_function(symbol, words, tokens)
      raise ArgumentError, "too many register arguments" if words > 6

      types = [WORD] * 6 + [-Fiddle::TYPE_LONG_LONG] * (4 * tokens)
      @functions[symbol] ||= Fiddle::Function.new(@handles.fetch(:views)[symbol], types, Fiddle::TYPE_INT, need_gvl: true)
    end

    # The address each library reports for the Lean runtime it uses.
    def runtime_identities
      { copies: function(:copies, "copy_runtime_identity", 0, VOID_POINTER).call.to_i,
        views: function(:views, "view_runtime_identity", 0, VOID_POINTER).call.to_i }
    end
  end

  # The copied operations of M4 and the dictionary operations of M5.
  class Copies
    attr_reader :package, :calls

    def initialize(package)
      @package = package
      @calls = 0
      open
    end

    # Agree with the package on its identity. The agreement is one switch for
    # the whole process: an open that the package refuses, from any caller,
    # closes the copy operations until someone opens them again.
    def open
      identity = @package.c_string("PROBE_ID")
      status = @package.function(:copies, "probe_open", 2).call(@package.constant("PROBE_ABI").to_i, identity.to_i)
      raise Refused.new(status, "probe_open") unless status.zero?

      self
    end

    def operations
      @package.schema.operations.keys
    end

    def live
      @package.function(:copies, "probe_live", 0, Fiddle::TYPE_SIZE_T).call
    end

    # Fail after +count+ more allocations. nil turns the failures off.
    def fail_after(count)
      @package.function(:copies, "probe_fail_after", 1, Fiddle::TYPE_VOID).call(count.nil? ? 2**64 - 1 : count)
    end

    # Call one operation by its C name, for example :nat_chain.
    def call(operation, *arguments)
      raise TypeError, "an operation is named by a Symbol" unless operation.instance_of?(Symbol)

      signature = @package.schema.operations.fetch(operation) { raise ArgumentError, "unknown operation #{operation}" }
      unless arguments.size == signature[:parameters].size
        raise ArgumentError, "#{operation} takes #{signature[:parameters].size} arguments, not #{arguments.size}"
      end

      memory = Memory.new(@package.schema)
      begin
        inputs = signature[:parameters].each_with_index.map { |type, index| memory.block(memory.encode(type, arguments[index], "argument #{index}")) }
        output, initial = memory.zeroed(signature[:result])
        size = initial.bytesize
        status = @package.function(:copies, signature[:symbol], inputs.size + 1).call(*inputs.map(&:to_i), output.to_i)
        @calls += 1
        unless status.zero?
          raise "#{operation} wrote its output although it refused" unless output[0, size] == initial

          raise Refused.new(status, operation.to_s)
        end
        begin
          memory.decode(signature[:result], output[0, size])
        ensure
          memory.clear(output)
        end
      ensure
        memory.release
      end
    end
  end

  # What the views of one context share: the runtime pointer, who may use it,
  # and the tokens whose Ruby objects were collected before they were closed.
  class Session
    attr_reader :package, :runtime, :pending

    def initialize(package, runtime)
      @package = package
      @runtime = runtime
      @thread = Thread.current
      @pid = Process.pid
      @pending = Queue.new
    end

    def open?
      !@runtime.nil?
    end

    def closed!
      @runtime = nil
    end

    # Refuse in Ruby what the package could not answer safely: a forked child
    # has no Lean threads, and another thread does not own the context.
    def guard
      raise IsolationError, "The context was opened in process #{@pid}" unless Process.pid == @pid
      raise IsolationError, "The context belongs to the thread that opened it" unless Thread.current.equal?(@thread)
      raise Refused.new(Views::STALE, "the destroyed context") unless open?

      close_pending
    end

    # Close the tokens that finalizers left behind. A finalizer may run on any
    # thread, so it only queues its token and the owning thread closes it here.
    def close_pending
      until @pending.empty?
        token = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
        token[0, 32] = @pending.pop
        @package.function(:views, "vo_close", 2).call(@runtime, token.to_i)
        token.call_free
      end
    end
  end

  # A live View token. Closing is explicit, or happens after the object is collected.
  class View
    ZERO = ("\0".b * 32).freeze

    attr_reader :session

    # +anchor+ is the view a borrowed child was read from. Holding it here
    # keeps the collector from closing an owner while its borrow is in use.
    def initialize(session, token, anchor = nil)
      @session = session
      @token = token
      @anchor = anchor
      ObjectSpace.define_finalizer(self, View.finalizer(session.pending, token.dup)) unless token == ZERO
    end

    # A duplicate would be a second claim on one token. Use Views#retain for a second owner.
    def initialize_copy(_source)
      raise TypeError, "a View cannot be duplicated"
    end

    # The proc must not hold the View itself, or the View would never be collected.
    def self.finalizer(pending, token)
      proc { pending << token }
    end

    def token
      @token.dup
    end

    def open?
      @token != ZERO
    end

    # A second Ruby object with the same token and no claim on it.
    def copy
      View.allocate.tap do |other|
        other.instance_variable_set(:@session, @session)
        other.instance_variable_set(:@token, @token.dup)
      end
    end

    # Drop the token without telling the package.
    def forget
      ObjectSpace.undefine_finalizer(self)
      @token = ZERO.dup
    end

    def close
      @session.guard
      buffer = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
      buffer[0, 32] = @token
      status = @session.package.function(:views, "vo_close", 2).call(@session.runtime, buffer.to_i)
      closed = buffer[0, 32]
      buffer.call_free
      raise Refused.new(status, "vo_close") unless status.zero?

      ObjectSpace.undefine_finalizer(self)
      @token = closed
      nil
    end
  end

  # One View context of M6.
  class Views
    OK, INVALID, LIMIT, ALLOC, REJECTED, STALE, MISSING, BUSY = (0..7).to_a
    CHECKED, TREE, ENTRIES, NESTED, ENTRY_TREES, HASH_TREES, NESTED_TREES = (1..7).to_a
    ROOTS = {
      CHECKED => ["vo_checked", "probe_checked_nat_t", false], TREE => ["vo_tree", "probe_tree_t", false],
      ENTRIES => ["vo_entries", "probe_tree_entries_t", true], NESTED => ["vo_nested", "probe_nested_tree_t", true],
      ENTRY_TREES => ["vo_entries", "probe_tree_entries_t", true], HASH_TREES => ["vo_entries", "probe_tree_entries_t", true],
      NESTED_TREES => ["vo_nested", "probe_nested_tree_t", true]
    }.freeze
    SHAPES = {
      checked: ["vo_snapshot_checked", "probe_checked_nat_t"], tree: ["vo_snapshot_tree", "probe_tree_t"],
      entries: ["vo_snapshot_entries", "probe_tree_entries_t"], nested: ["vo_snapshot_nested", "probe_nested_tree_t"]
    }.freeze

    attr_reader :package, :session

    def initialize(package)
      @package = package
      holder = Fiddle::Pointer.malloc(8, Fiddle::RUBY_FREE)
      holder[0, 8] = "\0".b * 8
      component = package.c_string("VO_COMPONENT")
      status = package.function(:views, "vo_open", 3).call(package.constant("VO_ABI").to_i, component.to_i, holder.to_i)
      raise Refused.new(status, "vo_open") unless status.zero?

      @session = Session.new(package, holder[0, 8].unpack1("Q"))
      holder.call_free
    end

    def open?
      @session.open?
    end

    def root(site, value)
      root_at(ROOTS.fetch(site) { raise ArgumentError, "unknown site #{site.inspect}" }[0], site, value)
    end

    # Call a root function with a site it may not serve.
    def root_at(function, site, value)
      type = ROOTS.values.find { |name, _, _| name == function }[1]
      sited = ROOTS.values.find { |name, _, _| name == function }[2]
      with_memory do |memory|
        input = memory.block(memory.encode(type, value))
        make(function, sited ? 4 : 3) { |out| sited ? [integer(site, "site"), input.to_i, out] : [input.to_i, out] }
      end
    end

    def retain(view)
      derive("vo_retain", [view]) { |out| [out] }
    end

    def pass(site, view)
      derive("vo_pass", [view]) { |out| [integer(site, "site"), out] }
    end

    # A borrowed child. It expires when its anchor closes.
    def child(view, index)
      derive("vo_child", [view], view) { |out| [integer(index, "index"), out] }
    end

    # A borrowed value of a dictionary view.
    def lookup(view, key)
      with_memory { |memory| derive("vo_lookup", [view], view) { |out| [key_block(memory, key), out] } }
    end

    def insert(view, key, part)
      with_memory { |memory| derive("vo_insert", [view, part]) { |out| [key_block(memory, key), out] } }
    end

    def remove(view, key)
      with_memory { |memory| derive("vo_remove", [view]) { |out| [key_block(memory, key), out] } }
    end

    def replace_fields(view, value)
      with_memory do |memory|
        input = memory.block(memory.encode("probe_checked_nat_t", value))
        derive("vo_replace_fields", [view]) { |out| [input.to_i, out] }
      end
    end

    def replace_element(view, index, part)
      derive("vo_replace_element", [view, part]) { |out| [integer(index, "index"), out] }
    end

    def replace_variant(view, part)
      derive("vo_replace_variant", [view, part]) { |out| [out] }
    end

    # A detached copy of what the view shows. +shape+ names its C type.
    def snapshot(view, shape)
      function, type = SHAPES.fetch(shape) { raise ArgumentError, "unknown shape #{shape.inspect}" }
      with_memory do |memory|
        output, initial = memory.zeroed(type)
        status = by_value(function, [@session.runtime, output.to_i], [view])
        raise Refused.new(status, function) unless status.zero?

        begin
          memory.decode(type, output[0, initial.bytesize])
        ensure
          memory.clear(output)
        end
      end
    end

    def info(view)
      with_memory do |memory|
        kind = memory.block("\0".b * 4)
        size = memory.block("\0".b * 4)
        status = by_value("vo_info", [@session.runtime, kind.to_i, size.to_i], [view])
        raise Refused.new(status, "vo_info") unless status.zero?

        { kind: kind[0, 4].unpack1("V"), size: size[0, 4].unpack1("V") }
      end
    end

    # Pin a view while the block runs, and return the block's value.
    #
    # Ruby leaves a block by raise, break, throw and return as well as by its
    # end. Each of them would jump over the package's frame, and the view
    # would stay pinned. So the block runs in a Fiber, where every such exit
    # is an exception. It is caught here and the package returns. Then an
    # exception is raised again, a break becomes the value of this call, and
    # a throw is thrown again. A return cannot be repeated from here and
    # arrives as a LocalJumpError.
    def visit(view, &block)
      raise ArgumentError, "visit needs a block" unless block

      @session.guard
      raised = nil
      result = nil
      closure = Fiddle::Closure::BlockCaller.new(Fiddle::TYPE_VOID, [Fiddle::TYPE_VOIDP]) do |_user|
        Fiber.new do
          result = block.call
        rescue Exception => error # rubocop:disable Lint/RescueException
          raised = error
        end.resume
      end
      status = by_value("vo_visit", [@session.runtime, closure.to_i, 0], [view])
      return raised.exit_value if raised.is_a?(LocalJumpError) && raised.reason == :break
      throw raised.tag, raised.value if raised.is_a?(UncaughtThrowError)
      raise raised if raised
      raise Refused.new(status, "vo_visit") unless status.zero?

      result
    end

    # The same call with nothing caught, to show what Ruby does then.
    def visit_unguarded(view, &block)
      @session.guard
      closure = Fiddle::Closure::BlockCaller.new(Fiddle::TYPE_VOID, [Fiddle::TYPE_VOIDP]) { |_user| block.call }
      status = by_value("vo_visit", [@session.runtime, closure.to_i, 0], [view])
      raise Refused.new(status, "vo_visit") unless status.zero?
    end

    # Move an owner into a ticket. The source view is zeroed.
    def transfer(view)
      exchange("vo_transfer", view)
    end

    # Take the owner a ticket carries. The ticket is zeroed.
    def take(ticket)
      exchange("vo_take", ticket)
    end

    def fail_after(count)
      @session.guard
      @package.function(:views, "vo_fail_after", 2, Fiddle::TYPE_VOID).call(@session.runtime, count.nil? ? 2**64 - 1 : count)
    end

    def counts
      @session.guard
      %i[owners live snapshots passes].to_h do |name|
        [name, @package.function(:views, "vo_#{name}", 1, Fiddle::TYPE_SIZE_T).call(@session.runtime)]
      end
    end

    # Destroy the context. Returns the package's status and never raises for it.
    def destroy
      @session.guard
      holder = Fiddle::Pointer.malloc(8, Fiddle::RUBY_FREE)
      holder[0, 8] = [@session.runtime].pack("Q")
      status = @package.function(:views, "vo_destroy", 1).call(holder.to_i)
      holder.call_free
      @session.closed! if status.zero?
      status
    end

    private

    def with_memory
      @session.guard
      memory = Memory.new(@package.schema)
      yield memory
    ensure
      memory&.release
    end

    def integer(value, name)
      raise TypeError, "#{name} must be an Integer, not #{value.class}" unless value.is_a?(Integer)
      raise ArgumentError, "#{name} must be between 0 and 4294967295" unless value.between?(0, 0xffffffff)

      value
    end

    def key_block(memory, key)
      raise TypeError, "a key must be a String, not #{key.class}" unless key.is_a?(String)

      memory.block(memory.encode("probe_scalar_string_t", key, "key")).to_i
    end

    # Call a function whose C signature has +tokens+ by value among its arguments.
    def by_value(function, words, views)
      views.each { |view| raise TypeError, "expected a VoGraph::View, not #{view.class}" unless view.is_a?(View) }
      padded = words + [0] * (6 - words.size)
      @package.token_function(function, words.size, views.size).call(*padded, *views.flat_map { |view| view.token.unpack("Q4") })
    end

    # Call a function that writes a new token, and wrap the token in a View.
    def make(function, words)
      out = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
      out[0, 32] = View::ZERO
      status = @package.function(:views, function, words).call(@session.runtime, *yield(out.to_i))
      finish(status, function, out)
    end

    def derive(function, views, anchor = nil)
      @session.guard
      out = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
      out[0, 32] = View::ZERO
      finish(by_value(function, [@session.runtime, *yield(out.to_i)], views), function, out, anchor)
    end

    def finish(status, function, out, anchor = nil)
      token = out[0, 32]
      out.call_free
      raise Refused.new(status, function) unless status.zero?

      View.new(@session, token, anchor)
    end

    def exchange(function, view)
      @session.guard
      raise TypeError, "expected a VoGraph::View, not #{view.class}" unless view.is_a?(View)

      source = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
      source[0, 32] = view.token
      out = Fiddle::Pointer.malloc(32, Fiddle::RUBY_FREE)
      out[0, 32] = View::ZERO
      status = @package.function(:views, function, 3).call(@session.runtime, source.to_i, out.to_i)
      if status.zero?
        # The package zeroed the source, so the Ruby object gives up its claim too.
        view.forget
      end
      source.call_free
      finish(status, function, out)
    end
  end
end
