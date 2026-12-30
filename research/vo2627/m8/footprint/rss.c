/* Outside the timed blocks. The allocator fields exclude private allocators. */
#include <malloc.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
void sample_rss(unsigned stage) {
    struct mallinfo2 mi=mallinfo2();
    FILE *fp=fopen("/proc/self/status","r");
    if(!fp) abort();
    size_t rss=0;
    char line[512];
    while(fgets(line,sizeof line,fp)) {
        if(strncmp(line,"VmRSS:",6)==0 && sscanf(line+6,"%zu",&rss)==1) break;
    }
    fclose(fp);
    if(!rss) abort();
    fprintf(stderr,"%u %zu %zu %zu\n",stage,rss*1024,mi.uordblks,mi.hblkhd);
}
