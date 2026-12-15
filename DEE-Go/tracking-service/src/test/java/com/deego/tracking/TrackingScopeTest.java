package com.deego.tracking;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.deego.tracking.client.*;
import com.deego.tracking.mapper.TrackingEventMapper;
import com.deego.tracking.messaging.StatusEventPublisher;
import com.deego.tracking.service.TrackingService;
import com.deego.tracking.dto.RecordEventRequest;
import feign.FeignException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class TrackingScopeTest {
    @Test void checksResourceOrganizationAndBranchBeforeScans() {
        var shipments=mock(ShipmentClient.class);
        var events=mock(TrackingEventMapper.class);
        var service=new TrackingService(events,shipments,mock(NotificationClient.class),mock(RoutingClient.class),mock(StatusEventPublisher.class),new ObjectMapper());
        when(shipments.scopedGet("DG20261213-1001",1L,2L,"MANAGER"))
                .thenReturn(Map.of("organizationId",9L,"branchId",2L));
        var error=assertThrows(ResponseStatusException.class,
                () -> service.checkAccess("DG20261213-1001",1L,2L,"MANAGER",true));
        assertEquals(HttpStatus.FORBIDDEN,error.getStatusCode());
        verifyNoInteractions(events);
    }

    @Test void unavailableShipmentCannotProduceASuccessfulScan() {
        var shipments=mock(ShipmentClient.class);
        var events=mock(TrackingEventMapper.class);
        var service=new TrackingService(events,shipments,mock(NotificationClient.class),mock(RoutingClient.class),mock(StatusEventPublisher.class),new ObjectMapper());
        var failure=mock(FeignException.class);
        when(failure.status()).thenReturn(-1);
        when(shipments.get("DG20261213-1001")).thenThrow(failure);
        var request=new RecordEventRequest(); request.setTrackingNo("DG20261213-1001"); request.setEventType("ARRIVED");
        var error=assertThrows(ResponseStatusException.class,() -> service.record(request));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,error.getStatusCode());
        verifyNoInteractions(events);
    }
}
