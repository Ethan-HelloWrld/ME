package com.deego.routing_service.dto;

import java.util.List;

public class MapResponse {

    private Long routeId;
    private Long courierId;
    private String status;
    private String polyline;
    private List<MapStopResponse> stops;

    public Long getRouteId() {
        return routeId;
    }

    public void setRouteId(Long routeId) {
        this.routeId = routeId;
    }

    public Long getCourierId() {
        return courierId;
    }

    public void setCourierId(Long courierId) {
        this.courierId = courierId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPolyline() {
        return polyline;
    }

    public void setPolyline(String polyline) {
        this.polyline = polyline;
    }

    public List<MapStopResponse> getStops() {
        return stops;
    }

    public void setStops(List<MapStopResponse> stops) {
        this.stops = stops;
    }
}