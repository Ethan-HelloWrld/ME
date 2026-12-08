package com.deego.routing_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.routing_service.domain.DeliveryRoute;
import com.deego.routing_service.domain.RouteStop;
import com.deego.routing_service.dto.CreateRouteRequest;
import com.deego.routing_service.dto.MapResponse;
import com.deego.routing_service.dto.MapStopResponse;
import com.deego.routing_service.dto.RouteResponse;
import com.deego.routing_service.mapper.DeliveryRouteMapper;
import com.deego.routing_service.mapper.RouteStopMapper;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RoutingService {

    private static final BigDecimal WAREHOUSE_LNG = new BigDecimal("121.4737000");
    private static final BigDecimal WAREHOUSE_LAT = new BigDecimal("31.2304000");
    private static final BigDecimal LNG_STEP = new BigDecimal("0.0100000");
    private static final BigDecimal LAT_STEP = new BigDecimal("0.0080000");

    private final DeliveryRouteMapper routeMapper;
    private final RouteStopMapper stopMapper;

    public RoutingService(DeliveryRouteMapper routeMapper, RouteStopMapper stopMapper) {
        this.routeMapper = routeMapper;
        this.stopMapper = stopMapper;
    }

    @Transactional
    public RouteResponse create(CreateRouteRequest request) {
        List<String> trackingNos = cleanTrackingNos(request.getTrackingNos());
        List<RouteStop> stops = new ArrayList<>();
        StringBuilder polyline = new StringBuilder();
        polyline.append(WAREHOUSE_LNG.toPlainString()).append(',').append(WAREHOUSE_LAT.toPlainString());

        LocalDateTime firstEta = LocalDateTime.of(request.getServiceDate(), LocalTime.of(9, 0));
        for (int i = 0; i < trackingNos.size(); i++) {
            int sequence = i + 1;
            BigDecimal lng = lng(sequence);
            BigDecimal lat = lat(sequence);
            polyline.append(';').append(lng.toPlainString()).append(',').append(lat.toPlainString());

            RouteStop stop = new RouteStop();
            stop.setSequenceNo(sequence);
            stop.setTrackingNo(trackingNos.get(i));
            stop.setPlannedEta(firstEta.plusMinutes(30L * i));
            stop.setStopStatus("PENDING");
            stops.add(stop);
        }

        DeliveryRoute route = new DeliveryRoute();
        route.setCourierId(request.getCourierId());
        route.setServiceDate(request.getServiceDate());
        route.setStatus("PLANNED");
        route.setPolyline(polyline.toString());
        route.setCreatedAt(LocalDateTime.now());
        routeMapper.insert(route);

        for (RouteStop stop : stops) {
            stop.setRouteId(route.getId());
            stopMapper.insert(stop);
        }

        RouteResponse response = new RouteResponse();
        response.setId(route.getId());
        response.setCourierId(route.getCourierId());
        response.setServiceDate(route.getServiceDate());
        response.setStatus(route.getStatus());
        response.setStopCount(stops.size());
        return response;
    }

    public MapResponse map(Long routeId) {
        DeliveryRoute route = routeMapper.selectById(routeId);
        if (route == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown route");
        }
        List<RouteStop> stops = stopMapper.selectList(
                new LambdaQueryWrapper<RouteStop>()
                        .eq(RouteStop::getRouteId, routeId)
                        .orderByAsc(RouteStop::getSequenceNo));
        List<MapStopResponse> points = new ArrayList<>();
        for (RouteStop stop : stops) {
            MapStopResponse point = new MapStopResponse();
            point.setSequenceNo(stop.getSequenceNo());
            point.setTrackingNo(stop.getTrackingNo());
            point.setPlannedEta(stop.getPlannedEta());
            point.setStopStatus(stop.getStopStatus());
            point.setLng(lng(stop.getSequenceNo()));
            point.setLat(lat(stop.getSequenceNo()));
            points.add(point);
        }
        MapResponse response = new MapResponse();
        response.setRouteId(route.getId());
        response.setCourierId(route.getCourierId());
        response.setStatus(route.getStatus());
        response.setPolyline(route.getPolyline());
        response.setStops(points);
        return response;
    }

    private List<String> cleanTrackingNos(List<String> raw) {
        List<String> trackingNos = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String value : raw) {
            if (value == null || value.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "trackingNos contains a blank value");
            }
            String trackingNo = value.trim();
            if (!seen.add(trackingNo)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate stop " + trackingNo);
            }
            trackingNos.add(trackingNo);
        }
        return trackingNos;
    }

    private BigDecimal lng(int sequence) {
        return WAREHOUSE_LNG.add(LNG_STEP.multiply(BigDecimal.valueOf(sequence)));
    }

    private BigDecimal lat(int sequence) {
        return WAREHOUSE_LAT.add(LAT_STEP.multiply(BigDecimal.valueOf(sequence)));
    }
}