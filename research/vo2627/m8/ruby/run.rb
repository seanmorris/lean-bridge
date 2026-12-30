# frozen_string_literal: true

# Build the gem, install it offline, and run every caller against one
# installed package.
#
#   ruby run.rb ROUTE PACKAGE_ROOT OTHER_ROUTE_ROOT WORK [OTHER_RUBY]
#
# ROUTE is ordinary or reviewed. PACKAGE_ROOT and OTHER_ROUTE_ROOT are the
# installed packages of this route and of the other one, each with lib,
# include and metadata. WORK is a directory to create things in. OTHER_RUBY
# is a second Ruby executable, to repeat everything on another version.
# UNLOAD_RUNS sets how often each unload script runs. The default is 100.
#
# The gem is built from gem/ and installed with `gem install --local` into
# an empty directory. Every caller then runs as its own process with only
# that directory on the gem path. Two records are written:
#
#   WORK/ROUTE.json       what the package and the client did. It names no
#                         Ruby version and is the same on every run.
#   WORK/ROUTE-ruby.json  the Ruby builds used, the gem archive, and how many
#                         runs ended with a signal at process exit.

require "digest"
require "fileutils"
require "json"
require "open3"
require "rbconfig"

route, package, other_route, work, other_ruby = ARGV
abort "ROUTE is ordinary or reviewed" unless %w[ordinary reviewed].include?(route)
package = File.realpath(package)
other_route = File.realpath(other_route)
root = File.join(work, route)
FileUtils.mkdir_p(root)
FileUtils.cp_r(File.join(__dir__, "test"), root)
SUITES = %w[layout copies dictionaries views gc isolation].freeze
ORDERS = %w[copies,views views,copies].freeze
SCENARIOS = %w[
  return exit uncaught stack abort exit-bang raise-in-block error-in-block exit-in-block throw-in-block
  break-in-block return-in-block stack-in-block timeout-in-block signal-in-block exit-bang-in-block
  unguarded-raise unguarded-break
].freeze

# Build with a fixed date so the archive is the same on every build, then
# install from that file alone.
def client(ruby)
  root = ENV["RUBY_GLIBC"]
  return [ruby] unless root
  [File.join(root, "ld-linux-x86-64.so.2"), "--library-path",
   "#{root}:#{File.expand_path('../lib', File.dirname(ruby))}", ruby]
end

def install(ruby, source, home)
  staged = "#{home}-source"
  FileUtils.cp_r(source, staged)
  gem = [ruby, "-S", "gem"]
  output, status = Open3.capture2e({ "SOURCE_DATE_EPOCH" => "315619200" }, *gem, "build", "vo_graph.gemspec", chdir: staged)
  abort "gem build failed: #{output}" unless status.success?
  built = Dir[File.join(staged, "*.gem")].fetch(0)
  archive = File.join(File.dirname(home), File.basename(home) + ".gem")
  FileUtils.mv(built, archive)
  FileUtils.remove_entry(staged)
  version = IO.popen([ruby, "-e", "print RUBY_VERSION"], &:read)
  if ENV["RUBY_PACKAGES"]
    saved = File.join(ENV.fetch("RUBY_PACKAGES"), version, "vo_graph-0.1.0.gem")
    abort "changed gem archive" unless FileUtils.compare_file(saved, archive)
    archive = saved
  end
  environment = { "GEM_HOME" => home, "GEM_PATH" => home }
  output, status = Open3.capture2e(environment, *gem, "install", "--local", "--no-document", "--ignore-dependencies", "--install-dir", home, archive)
  abort "gem install failed: #{output}" unless status.success?
  loaded, status = Open3.capture2e(environment, *client(ruby), "-e", 'require "vo_graph"; abort "loader" if ENV["RUBY_GLIBC"] && !File.read("/proc/self/maps").include?(File.join(ENV["RUBY_GLIBC"],"libc.so.6")); puts $LOADED_FEATURES.grep(/vo_graph\.rb\z/)')
  abort "the installed gem did not load: #{loaded}" unless status.success? && loaded.strip.start_with?(File.realpath(home))
  { archive: Digest::SHA256.file(archive).hexdigest, loadedFrom: loaded.strip.delete_prefix("#{File.realpath(home)}/") }
end

# Run one caller as its own process, with only the installed gem on its path.
def run(ruby, home, root, script, arguments, order: nil)
  environment = { "GEM_HOME" => home, "GEM_PATH" => home, "RUBYLIB" => nil, "RUBYOPT" => nil }
  environment["VO_ORDER"] = order if order
  stdout, stderr, status = Open3.capture3(environment, *client(ruby), File.join(root, "test", script), *arguments, chdir: root)
  line = stdout.lines.last
  report = begin
    line && JSON.parse(line)
  rescue JSON::ParserError
    nil
  end
  { exit: status.exitstatus, signal: status.termsig, report: report, stderr: stderr }
end

# Every suite in both load orders, and every abrupt exit.
def observe(ruby, home, root, package, other_route)
  suites = SUITES.to_h do |suite|
    reports = ORDERS.map do |order|
      result = run(ruby, home, root, "#{suite}.rb", [package, other_route], order: order)
      unless result[:exit]&.zero? && result[:report]
        abort "#{suite} (#{order}) failed with #{result.values_at(:exit, :signal).inspect}: #{result[:stderr][0, 600]}"
      end
      result[:report].reject { |key, _| key == "ruby" }
    end
    # The load order may change nothing but its own name in the report.
    unless reports.map { |report| report.reject { |key, _| key == "order" } }.uniq.size == 1
      abort "#{suite} differs between the two load orders"
    end
    [suite, reports[0].reject { |key, _| key == "order" }.merge("orders" => reports.map { |report| report["order"] })]
  end
  faults = SCENARIOS.to_h do |scenario|
    result = run(ruby, home, root, "faults.rb", [package, scenario])
    error = result[:stderr][/\((\w+(?:::\w+)*)\)$/, 1]
    [scenario, { "exit" => result[:exit], "signal" => result[:signal], "error" => error }.merge(result[:report] || { "shutdown" => false })]
  end
  { "suites" => suites, "faults" => faults }
end

ruby = RbConfig.ruby
home = File.join(root, "gems")
built = install(ruby, File.join(__dir__, "gem"), home)
seen = observe(ruby, home, root, package, other_route)

identities = { "probe.h" => "PROBE_ID", "views.h" => "VO_COMPONENT" }.to_h do |header, name|
  [name, File.read(File.join(package, "include", header))[/#{name} "([0-9a-f]+)"/, 1]]
end
# The digest of every installed file the client reads or loads.
read = %w[
  include/probe-graph-types.h include/probe-graph.h include/probe.h include/views.h metadata/sizes.txt
  lib/libleanshared.so lib/libvo_copies.so lib/libvo_graph.so lib/libvo_views.so
]
files = read.to_h { |name| [name, Digest::SHA256.file(File.join(package, name)).hexdigest] }
sources = Dir.chdir(File.join(__dir__, "gem")) { Dir["**/*"].select { |name| File.file?(name) }.sort.to_h { |name| [name, Digest::SHA256.file(name).hexdigest] } }
record = { "route" => route, "identities" => identities, "package" => files, "gem" => { "loadedFrom" => built[:loadedFrom], "sources" => sources } }.merge(seen)
File.write(File.join(work, "#{route}.json"), "#{JSON.pretty_generate(record)}\n")

builds = { "route" => route, "ruby" => RUBY_VERSION, "fiddle" => `#{ruby} -e 'require "fiddle"; print Fiddle::VERSION'`, "gemArchive" => built[:archive] }
if other_ruby
  # A second Ruby must observe exactly what the first one did, from its own install.
  other_home = File.join(root, "gems-other")
  other_built = install(other_ruby, File.join(__dir__, "gem"), other_home)
  again = observe(other_ruby, other_home, root, package, other_route)
  unless again == seen
    differing = (SUITES.reject { |suite| again["suites"][suite] == seen["suites"][suite] } + SCENARIOS.reject { |name| again["faults"][name] == seen["faults"][name] })
    abort "The second Ruby observed something else in: #{differing.join(', ')}"
  end
  builds["sameOn"] = `#{other_ruby} -e 'print RUBY_VERSION'`
  builds["otherFiddle"] = `#{other_ruby} -e 'require "fiddle"; print Fiddle::VERSION'`
  builds["otherGemArchive"] = other_built[:archive]
end

# Unloading. Both scripts end normally. Count the runs that a signal ended,
# one run of each in turn so that machine load falls on both alike.
runs = Integer(ENV.fetch("UNLOAD_RUNS", "100"))
signals = { "client" => 0, "closing" => 0 }
runs.times do
  signals.each_key do |mode|
    result = run(ruby, home, root, "unload.rb", [package, mode])
    if result[:signal]
      signals[mode] += 1
    elsif !result[:exit].zero?
      abort "unload #{mode} failed with exit #{result[:exit]}: #{result[:stderr][0, 300]}"
    end
  end
end
builds["unload"] = { "runsEach" => runs, "endedWithASignal" => signals }
File.write(File.join(work, "#{route}-ruby.json"), "#{JSON.pretty_generate(builds)}\n")

totals = %w[copies dictionaries views].sum { |suite| seen["suites"][suite]["checks"] }
puts "#{route} #{JSON.generate(checks: totals, ruby: RUBY_VERSION, sameOn: builds['sameOn'], unloadSignals: signals)}"
