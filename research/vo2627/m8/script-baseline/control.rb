# What Ruby alone keeps after building, copying and dropping the widest
# tree twice. No package is loaded. lifecycle.rb reads its memory the same
# way, so the two can be compared.
#
#   ruby control.rb
require "json"
memory = lambda do
  fields = File.read("/proc/self/status").scan(/^(VmRSS|VmHWM|RssAnon|RssFile):\s+(\d+) kB$/).to_h
  { rssKb: fields["VmRSS"].to_i, peakKb: fields["VmHWM"].to_i, anonKb: fields["RssAnon"].to_i, fileKb: fields["RssFile"].to_i }
end
stages = []
stage = lambda do |name|
  GC.start
  stages << { stage: name, **memory.() }
end
stage.("start")
2.times do |pass|
  wide = { kind: :children, xs: (1..65_535).map { |n| { kind: :leaf, n: n } } }
  # A deep copy made by Ruby stands in for the two values the gem returns.
  sums = Array.new(2) { Marshal.load(Marshal.dump(wide))[:xs].sum { |item| item[:n] } }
  raise "wrong sum" unless sums == [2_147_450_880, 2_147_450_880]
  stage.("wide#{pass + 1}")
  wide = nil
  stage.("wide#{pass + 1}Closed")
end
puts JSON.generate(ruby: RUBY_VERSION, leaves: 65_535, stages: stages)
