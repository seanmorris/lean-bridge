/* Resolve two independently loaded modules, including from a later thread. */
#include <assert.h>
#include <dlfcn.h>
#include <stdio.h>
#ifdef __EMSCRIPTEN_PTHREADS__
#include <pthread.h>
#endif

typedef int (*operation)(int);

static void *probe(void *argument) {
    void **modules = argument;
    for (int i = 0; i < 2; ++i) {
        operation first = (operation)dlsym(modules[i], "transform");
        assert(first && first(13) == 14 + i);
        int *data = dlsym(modules[i], "offset");
        assert(data && *data == i + 1);
        operation global = (operation)dlsym(modules[i], "via_global");
        assert(global);
        printf("module %d, relocated value %d\n", i, global(13));
        for (int n = 0; n < 1000; ++n) {
            operation found = (operation)dlsym(modules[i], "transform");
            assert(found == first && found(n) == n + i + 1);
            assert(dlsym(modules[i], "offset") == data);
        }
        assert(!dlsym(modules[i], "missing") && dlerror());
        assert(!dlsym(modules[i], "constructor") && dlerror());
    }
    return NULL;
}

int main(void) {
    void *modules[] = {dlopen("first.wasm", RTLD_NOW | RTLD_LOCAL),
                       dlopen("second.wasm", RTLD_NOW | RTLD_LOCAL)};
    assert(modules[0] && modules[1]);
    probe(modules);
#ifdef __EMSCRIPTEN_PTHREADS__
    pthread_t thread;
    assert(!pthread_create(&thread, NULL, probe, modules));
    assert(!pthread_join(thread, NULL));
#endif
    probe(modules);
    assert(!dlclose(modules[1]) && !dlclose(modules[0]));
    puts("lookup passed");
    return 0;
}
