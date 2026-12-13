package com.deego.shipment.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import com.deego.shipment.domain.Shipment;
import com.deego.shipment.mapper.ShipmentMapper;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class ShipmentServiceTest {
    private final ShipmentMapper mapper = mock(ShipmentMapper.class);
    private final ShipmentService service = new ShipmentService(mapper);

    private Shipment row(String status) {
        Shipment row = new Shipment();
        row.setId(1L); row.setOrganizationId(1L); row.setBranchId(2L);
        row.setTrackingNo("DG20261213-1001"); row.setRecipientName("Fictional Recipient");
        row.setStatus(status); row.setPickup("READY");
        return row;
    }

    @Test void searchesAndFiltersScopedManifestWithoutChangingResponseShape() {
        when(mapper.selectList(any())).thenReturn(List.of(row("CREATED"), row("SORTED")));
        assertEquals(1, service.list(2L,"MANAGER",2L,1L,null,"sorted","fictional").size());
        assertTrue(service.list(2L,"MANAGER",2L,1L,null,null,"no match").isEmpty());
    }

    @Test void rejectsInvalidFilterWithoutQueryingDatabase() {
        assertThrows(ResponseStatusException.class,
                () -> service.list(2L,"MANAGER",2L,1L,null,"invented",null));
        verifyNoInteractions(mapper);
    }

    @Test void forbidsCrossOrganizationAndBranchWritesBeforePersistence() {
        when(mapper.selectOne(any())).thenReturn(row("CREATED"));
        for (Long[] scope : new Long[][] {{9L,2L},{1L,9L}}) {
            var error = assertThrows(ResponseStatusException.class,
                    () -> service.updateStatus("DG20261213-1001","AT_WAREHOUSE",null,scope[0],"MANAGER",scope[1]));
            assertEquals(HttpStatus.FORBIDDEN,error.getStatusCode());
        }
        verify(mapper,never()).updateById(any(Shipment.class));
    }

    @Test void heldAndClosedShipmentsCannotBeDispatched() {
        Shipment row = row("SORTED"); row.setPickup("HELD");
        when(mapper.selectOne(any())).thenReturn(row);
        assertEquals(HttpStatus.CONFLICT,assertThrows(ResponseStatusException.class,
                () -> service.updateStatus(row.getTrackingNo(),"OUT_FOR_DELIVERY",null,1L,"MANAGER",2L)).getStatusCode());
        row.setStatus("DELIVERED");
        assertEquals(HttpStatus.CONFLICT,assertThrows(ResponseStatusException.class,
                () -> service.updateStatus(row.getTrackingNo(),"AT_WAREHOUSE",null,1L,"MANAGER",2L)).getStatusCode());
        verify(mapper,never()).updateById(any(Shipment.class));
    }
}
