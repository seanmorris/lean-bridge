# frozen_string_literal: true

Gem::Specification.new do |spec|
  spec.name = "vo_graph"
  spec.version = File.read(File.join(__dir__, "lib/vo_graph.rb"))[/VERSION = "([^"]+)"/, 1]
  spec.summary = "Ruby client for an installed M4 to M6 research package"
  spec.description = "Reads the installed C headers of one package, loads its shared libraries through Fiddle, and converts values by the field names of the C types."
  spec.authors = ["lean-bridge research"]
  spec.license = "MIT"
  spec.required_ruby_version = ">= 3.1"
  spec.files = ["lib/vo_graph.rb"]
  spec.require_paths = ["lib"]
end
