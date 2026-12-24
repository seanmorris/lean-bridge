/** @file Smallest use of the package: typed values, then the same document written back. */
import { normalize, parse } from "@lean-gallery/yaml";

const text = "name: bridge\nport: \"8080\"\nretries: 3\ntags: [lean, yaml]\n";
console.log(parse(text).ok[0].pairs.map(([key, value]) => key.s + " is a " + value.kind).join(", "));
// name is a str, port is a str, retries is a int, tags is a seq
console.log(normalize(text).ok);
// name: bridge
// port: 8080
// retries: 3
// tags: [lean, yaml]
// The typed values keep "8080" a string. L4YAML 0.6.0 writes it back without the quotes.
