# frozen_string_literal: true

# Shared counting for the Ruby callers. A failed check ends the run with
# status 1 and names its label. A refusal is counted only when the call
# really raised one of the expected kinds.

require "json"
require "vo_graph"

module Check
  @checks = 0
  @rejected = 0
  @layers = { ruby: 0, native: 0 }
  @recover = nil

  class << self
    attr_reader :checks, :rejected, :layers
    # A proc that runs after every refusal: a valid call that must still work.
    attr_accessor :recover

    # The package named on the command line, loaded in the order VO_ORDER gives.
    def package
      order = ENV.fetch("VO_ORDER", "copies,views").split(",").map(&:to_sym)
      VoGraph::Package.new(ARGV.fetch(0), order: order)
    end

    def that(passed, label)
      unless passed
        warn "check #{@checks + 1} failed: #{label}"
        exit 1
      end
      @checks += 1
    end

    def same(actual, expected, label)
      that(actual == expected && actual.class == expected.class, "#{label}: got #{actual.inspect[0, 300]}")
    end

    # The block must raise. An Integer names the status the package must
    # give, :ruby means the client must refuse before any native call, and
    # nil accepts a refusal from either layer.
    def refused(label, status = nil)
      seen = nil
      begin
        yield
        that(false, "#{label} was accepted")
      rescue VoGraph::Refused => e
        seen = e.status
        that(status.nil? || status == seen, "#{label} gave status #{seen}")
        @layers[:native] += 1
      rescue TypeError, ArgumentError => e
        that(status.nil? || status == :ruby, "#{label} was refused in Ruby: #{e.message[0, 200]}")
        @layers[:ruby] += 1
      end
      @checks += 1
      @rejected += 1
      @recover&.call
      seen
    end

    # Count a refusal that the caller observed by other means.
    def count_refusal(layer)
      @rejected += 1
      @layers[layer] += 1
    end

    # The largest size a predicate accepts, found without assuming where the line is.
    def largest(cap)
      that(yield(0), "the smallest value is accepted")
      low = 0
      high = 1
      while high <= cap && yield(high)
        low = high
        high *= 2
      end
      that(high <= cap, "a refusal exists below the search cap")
      while high - low > 1
        middle = (low + high) / 2
        yield(middle) ? low = middle : high = middle
      end
      low
    end

    def report(suite, more = {})
      puts JSON.generate({
        host: "ruby-fiddle", suite: suite, ruby: RUBY_VERSION, order: ENV.fetch("VO_ORDER", "copies,views"),
        checks: @checks, rejected: @rejected, refusedBy: @layers
      }.merge(more))
    end
  end
end
