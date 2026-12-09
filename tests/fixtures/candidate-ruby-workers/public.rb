# frozen_string_literal: true
# A downstream client: no producer paths, generated internals, or compiler.
require "json"
require "lean_bridge/workshop"
require "lean_bridge/workshop_peer"

class Box
  attr_accessor :level, :fault
  def initialize(level) = (@level = level)
  def read
    raise fault if fault
    level
  end
  def identity = self
end
class Leaf
  def read = 9
end
def check(value, reason) = (raise reason unless value)
def refused(type)
  yield
rescue type => error
  error
else
  raise "expected #{type}"
end

api, peer = LeanBridge::Workshop, LeanBridge::WorkshopPeer
zero, max = Box.new(0), Box.new(0xffff_ffff)
row = {}
api.bind_hosts(box: Box, leaf: Leaf) do
  peer.bind_hosts(box: Box, leaf: Leaf) do
    row[:mapped] = [api.mapped(zero), api.mapped(max)]
    check(row[:mapped] == [0, 0xffff_ffff], "EIO success did not return immediate boundary values")
    zero.fault = ArgumentError.new("observe this failure")
    check(refused(ArgumentError) { api.read(zero) }.equal?(zero.fault), "IO lost application exception")
    err = refused(api::DeclaredError) { api.mapped(zero) }
    row[:error] = [err.declaration, err.payload]
    check(row[:error] == ["Workshop.mapped", "host read failed"], "EIO misclassified a failure")
    zero.fault = nil
    check(api.read(zero) == 0 && api.mapped(zero) == 0, "recoverable failure damaged the installed API")
    check(refused(api::DeclaredError) { api.reject(zero) }.payload.equal?(zero), "EIO lost its object")
    check(api.outcome(zero).await.value.equal?(zero), "returned Except was thrown")
    refused(TypeError) { api.plain(Object.new) }
    check(api.plain(max).equal?(max), "valid object rejected after invalid argument")
    calls = 0
    task = api.relay(zero) do |v|
      calls += 1
      check(v.equal?(zero), "callback argument identity changed")
      max
    end
    check(task.await.equal?(max) && task.await.equal?(max) && calls == 1, "callback or settlement repeated")
    refused(TypeError) { api.relay(max) { Object.new }.await }
    check(api.relay(max) { |v| v }.await.equal?(max), "invalid callback reply damaged next call")
    row[:peer] = peer.update(max, 17)
    check(row[:peer] == 17 && api.read(max) == 17, "peer mutation did not reach primary object")
    row[:scalar] = [api.scalar(0).await, api.scalar(0xffff_ffff).await]
    check(row[:scalar] == [1, 0], "UInt32 task did not wrap at its boundary")
    cancelled = api.relay(zero) { raise "cancelled callback dispatched" }
    row[:cancel] = [cancelled.cancel, cancelled.cancel]
    check(row[:cancel] == [true, false], "non-idempotent cancellation")
    refused(api::Cancelled) { cancelled.await }
    check(api.relay(zero) { |v| v }.await.equal?(zero), "cancellation damaged subsequent work")
    stream = api.open_cursor(zero)
    check(stream.next.equal?(zero), "wrong cursor item")
    step = refused(api::StepError) { stream.next }
    check(step.declaration == "Workers.pull" && step.payload.equal?(zero), "wrong typed cursor failure")
    check(api.open_cursor(max).each { |v| break v }.equal?(max), "fresh cursor unusable after step error")
    row[:callback_calls] = calls
  end
end
puts JSON.generate(row)
