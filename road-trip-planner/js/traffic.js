let trafficLayer;

export const initTraffic = (map) => {
    trafficLayer = new google.maps.TrafficLayer();
    // Default is off, so we don't setMap yet
};

export const toggleTraffic = (map, isEnabled) => {
    if (!trafficLayer) {
        trafficLayer = new google.maps.TrafficLayer();
    }

    if (isEnabled) {
        trafficLayer.setMap(map);
    } else {
        trafficLayer.setMap(null);
    }
};
