package com.deego.shipment;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class InstanceHeaderFilterTest {
    @Test void distinguishesCopiesWithoutChangingBody() throws Exception {
        for (String instance : new String[] {"professor-shipment-1", "professor-shipment-2"}) {
            MockHttpServletResponse response = new MockHttpServletResponse();
            new InstanceHeaderFilter(instance).doFilter(new MockHttpServletRequest(), response,
                    (request, result) -> result.getWriter().write("[]"));
            assertEquals(instance, response.getHeader("X-Deego-Instance"));
            assertEquals("[]", response.getContentAsString());
        }
    }
}
