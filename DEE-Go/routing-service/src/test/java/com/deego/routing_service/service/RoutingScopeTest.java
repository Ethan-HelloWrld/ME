package com.deego.routing_service.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import com.deego.routing_service.client.NotificationClient;
import com.deego.routing_service.domain.ProposedRoute;
import com.deego.routing_service.mapper.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

class RoutingScopeTest {
    @Test void refusesForeignProposalBeforeChangingRoutes() {
        var proposals=mock(ProposedRouteMapper.class);
        var routes=mock(DeliveryRouteMapper.class);
        var stops=mock(RouteStopMapper.class);
        var notifications=mock(NotificationClient.class);
        var service=new RoutingService(routes,stops,proposals,notifications,new ObjectMapper(),
                RestClient.builder(),"http://localhost:1","http://localhost:1");
        var row=new ProposedRoute(); row.setOrganizationId(1L); row.setBranchId(2L);
        when(proposals.selectById(4L)).thenReturn(row);
        for (Long[] scope : new Long[][] {{9L,2L},{1L,9L}}) {
            var error=assertThrows(ResponseStatusException.class,
                    () -> service.apply(4L,"MANAGER",scope[1],scope[0]));
            assertEquals(HttpStatus.FORBIDDEN,error.getStatusCode());
        }
        verifyNoInteractions(routes,stops,notifications);
        verify(proposals,never()).updateById(any(ProposedRoute.class));
    }
}
