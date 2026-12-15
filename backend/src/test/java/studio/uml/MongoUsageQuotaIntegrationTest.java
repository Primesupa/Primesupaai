package studio.uml;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.Test;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * Optional integration coverage against a real MongoDB deployment.
 * CI intentionally skips this class unless MONGODB_TEST_URI is configured.
 */
class MongoUsageQuotaIntegrationTest {
    @Test void mongoReservationsAreAtomicAndPersistAcrossServiceInstances() throws Exception {
        String uri=System.getenv("MONGODB_TEST_URI");
        Assumptions.assumeTrue(uri!=null&&!uri.isBlank(),"Set MONGODB_TEST_URI to run real MongoDB quota integration tests.");
        String owner="quota-integration-"+UUID.randomUUID();
        try(MongoDatabaseService firstDb=new MongoDatabaseService(uri,"primesupa_usage_integration_test")) {
            firstDb.initializeSchema();
            UsageQuotaService first=new UsageQuotaService(firstDb);
            List<UsageQuotaService.Reservation> accepted=Collections.synchronizedList(new ArrayList<>());
            ExecutorService pool=Executors.newFixedThreadPool(20);
            try {
                List<Future<?>> tasks=new ArrayList<>();
                for(int i=0;i<20;i++)tasks.add(pool.submit(()->{
                    try { accepted.add(first.reserve(UsageQuotaService.Kind.IMAGE,owner,5,15,100_000)); }
                    catch(UsageQuotaService.QuotaExceededException expected) { }
                }));
                for(Future<?> task:tasks)task.get();
                assertEquals(5,accepted.size(),"Mongo's conditional counter update must allow only five winners");
            } finally {pool.shutdownNow();}

            try(MongoDatabaseService restartedDb=new MongoDatabaseService(uri,"primesupa_usage_integration_test")) {
                restartedDb.initializeSchema();
                UsageQuotaService restarted=new UsageQuotaService(restartedDb);
                assertThrows(UsageQuotaService.QuotaExceededException.class,
                    ()->restarted.reserve(UsageQuotaService.Kind.IMAGE,owner,5,15,100_000));
                for(var reservation:accepted)restarted.release(reservation);
            }
        }
    }
}
