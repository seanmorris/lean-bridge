/* Both modules deliberately export identical names. */
int offset = OFFSET;
int transform(int input) { return input + OFFSET; }
/* Observe Emscripten's cross-module data relocation independently of dlsym. */
int via_global(int input) { return input + offset; }
