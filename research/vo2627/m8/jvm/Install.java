import java.io.File;
import org.apache.maven.repository.internal.MavenRepositorySystemUtils;
import org.eclipse.aether.RepositorySystem;
import org.eclipse.aether.artifact.DefaultArtifact;
import org.eclipse.aether.graph.Dependency;
import org.eclipse.aether.collection.CollectRequest;
import org.eclipse.aether.installation.InstallRequest;
import org.eclipse.aether.repository.LocalRepository;
import org.eclipse.aether.resolution.DependencyRequest;

/** Use Maven's bundled resolver offline. No remote, settings file, or build plugin. */
@SuppressWarnings("deprecation")
public final class Install {
    public static void main(String[] args) throws Exception {
        var system = MavenRepositorySystemUtils.newServiceLocator().getService(RepositorySystem.class);
        var session = MavenRepositorySystemUtils.newSession().setOffline(true);
        session.setLocalRepositoryManager(system.newLocalRepositoryManager(session,new LocalRepository(args[1])));
        var graph = new DefaultArtifact("org.leanbridge:probe-" + args[2] + ":jar:0.1.0");
        if (args[0].equals("install")) {
            var req = new InstallRequest();
            req.addArtifact(graph.setFile(new File(args[3])));
            req.addArtifact(new DefaultArtifact("org.leanbridge:probe-" + args[2] + ":pom:0.1.0")
                .setFile(new File(args[4])));
            req.addArtifact(new DefaultArtifact("org.jetbrains.kotlin:kotlin-stdlib:jar:2.2.0")
                .setFile(new File(args[5])));
            system.install(session,req);
            return;
        }
        var collect = new CollectRequest().setRoot(new Dependency(graph,"compile"));
        var result = system.resolveDependencies(session,new DependencyRequest(collect,null));
        if (result.getArtifactResults().size() != 2) throw new AssertionError("Graph and Kotlin required");
        for (var file : result.getArtifactResults())
            System.out.println(file.getArtifact().getFile().getCanonicalPath());
    }
}
