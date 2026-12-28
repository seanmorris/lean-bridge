# Layered OCI images of the locked build engines, for the Docker backend. Each image holds one engine's
# runtime closure, busybox for the entrypoint's shell, and the builder entrypoint, which runs the
# engine program directly because LEAN_BRIDGE_ENGINE_PROGRAM names it. Nothing else from a
# distribution is included. The images are built from the locked flake with fixed timestamps, so
# each rebuilds to the same stream and the same registry digest.
{ pkgs, engines, entrypoint, source }:
let
  builder = pkgs.writeScriptBin "lean-bridge-builder" (builtins.readFile entrypoint);
  image = output: engine: pkgs.dockerTools.streamLayeredImage {
    name = "lean-bridge-engine";
    tag = output;
    contents = [ pkgs.busybox builder engine ];
    extraCommands = "mkdir -p workspace tmp && chmod 1777 tmp";
    maxLayers = 100;
    config = {
      Entrypoint = [ "${builder}/bin/lean-bridge-builder" ];
      Cmd = [ "component" ];
      WorkingDir = "/workspace";
      Env = [
        "LEAN_BRIDGE_ENGINE_OUTPUT=${output}"
        "LEAN_BRIDGE_ENGINE_PROGRAM=${pkgs.lib.getExe engine}"
        "PATH=/bin"
      ];
      Labels = {
        "org.opencontainers.image.source" = source;
        "org.opencontainers.image.title" = "Lean Bridge ${output}";
        "org.opencontainers.image.description" = "The locked Lean Bridge build engine ${output}, run by the lean-bridge CLI's Docker backend.";
      };
    };
  };
in
pkgs.lib.mapAttrs' (output: engine: pkgs.lib.nameValuePair "${output}-image" (image output engine)) engines
