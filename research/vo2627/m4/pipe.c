/* Internal Node transport. Explicit tags and lengths, never host addresses. */
#include "probe.h"
#include <stdlib.h>
#include <stdio.h>
#include <stdint.h>
#include <string.h>

enum { CAP = 16 * 1024 * 1024, MAX_NODES = 262144 };
static size_t bytes = CAP, nodes = MAX_NODES, memory = CAP, response = CAP;
typedef struct Block { struct Block *prev; max_align_t alignment; } Block;
static Block *head;

static void clean(void) {
  while (head) {
    Block *prev = head->prev;
    free(head);
    head = prev;
  }
}

static void *reserve(size_t count, size_t width) {
  if (!count) return NULL;
  if (!width || count > memory / width) exit(2);
  memory -= count * width;
  Block *block = calloc(1, sizeof *block + count * width);
  if (!block) exit(3);
  block->prev = head;
  head = block;
  return block + 1;
}
static void read_data(void *data, size_t size) {
  if (size > bytes || (size && fread(data, 1, size, stdin) != size)) exit(1);
  bytes -= size;
}
static void write_data(const void *data, size_t size) {
  if (size > response || (size && fwrite(data, 1, size, stdout) != size)) exit(4);
  response -= size;
}
static uint32_t get_word(void) { uint32_t v; read_data(&v, sizeof v); return v; }
static void put_word(uint32_t v) { write_data(&v, sizeof v); }
static void enter(size_t depth) {
  if (depth > 128 || !nodes) exit(2);
  --nodes;
}
#include "dispatch.inc"

int main(void) {
  if (atexit(clean) != 0) return 3;
  if (get_word() != PROBE_ABI) return 5;
  char id[65] = {0};
  read_data(id, 64);
  if (probe_open(PROBE_ABI, id)) return 5;
  uint32_t code = dispatch(get_word());
  return probe_live() ? 6 : (int)code;
}
