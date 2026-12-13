package com.deego.ai_agent_service.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

class PlanScopeTest {
    @Test void checksIncidentAndEveryParcelWithGatewayScope() {
        var builder = RestClient.builder();
        var server = MockRestServiceServer.bindTo(builder).build();
        var scope = new PlanScope(builder.build(), "http://localhost:8085", "http://localhost:8082");
        server.expect(requestTo("http://localhost:8085/fleet/delays/1"))
                .andExpect(header("X-Deego-Organization-Id", "1"))
                .andRespond(withSuccess("{\"organizationId\":1,\"branchId\":2}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://localhost:8082/shipments/DG20261213-1001"))
                .andExpect(header("X-Deego-Branch-Id", "2"))
                .andRespond(withSuccess("{\"organizationId\":1,\"branchId\":2}", MediaType.APPLICATION_JSON));
        scope.check(1L, List.of("DG20261213-1001"), 1L, 2L, "MANAGER", true);
        server.verify();
    }

    @Test void rejectsIncompleteScopeBeforeNetwork() {
        var scope = new PlanScope(RestClient.builder(), "http://localhost:1", "http://localhost:1");
        var error = assertThrows(ResponseStatusException.class,
                () -> scope.check(1L, List.of(), 1L, null, "MANAGER", true));
        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
    }

    @Test void rejectsOtherOrganizationAndOwnerWriteToAnotherBranch() {
        for (String body : new String[] {"{\"organizationId\":9,\"branchId\":2}",
                "{\"organizationId\":1,\"branchId\":9}"}) {
            var builder = RestClient.builder();
            var server = MockRestServiceServer.bindTo(builder).build();
            var scope = new PlanScope(builder.build(), "http://localhost:8085", "http://localhost:8082");
            server.expect(requestTo("http://localhost:8085/fleet/delays/1"))
                    .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
            var error = assertThrows(ResponseStatusException.class,
                    () -> scope.check(1L,List.of(),1L,2L,"OWNER",true));
            assertEquals(HttpStatus.FORBIDDEN,error.getStatusCode());
            server.verify();
        }
    }
}
