import { getMap } from './map.js';

let directionsService;
let directionsRenderer;

export const initRouteServices = () => {
    directionsService = new google.maps.DirectionsService();
    directionsRenderer = new google.maps.DirectionsRenderer({
        map: getMap(),
        draggable: true, // Allow users to drag and modify the route
        suppressMarkers: false,
        polylineOptions: {
            strokeColor: "#2563eb",
            strokeWeight: 6,
            strokeOpacity: 0.8
        }
    });
};

export const getDirectionsRenderer = () => directionsRenderer;

/**
 * Enhanced Route Calculation
 * Supports multi-stop waypoints and optimization.
 */
export const calculateRoute = (origin, destination, waypoints = [], options = {}) => {
    if (!origin || !destination) return Promise.reject("Origin and destination required");

    // Format waypoints for Google API
    const googleWaypoints = waypoints.map(wp => ({
        location: wp,
        stopover: true
    }));

    // Determine Travel Mode
    let travelMode = google.maps.TravelMode.DRIVING;
    if (options.vehicleMode === 'bike') {
        // Try TWO_WHEELER if available (specific regions), fallback to BICYCLING or DRIVING
        travelMode = google.maps.TravelMode.TWO_WHEELER || google.maps.TravelMode.DRIVING;
    }

    const request = {
        origin: origin,
        destination: destination,
        waypoints: googleWaypoints,
        optimizeWaypoints: options.optimizeWaypoints ?? true,
        travelMode: travelMode,
        provideRouteAlternatives: true,
        avoidHighways: options.avoidHighways ?? false,
        avoidTolls: options.avoidTolls ?? false
    };

    // Add traffic awareness for fastest routes
    if (options.useTraffic) {
        request.drivingOptions = {
            departureTime: new Date(),
            trafficModel: 'bestguess'
        };
    }

    return new Promise((resolve, reject) => {
        directionsService.route(request, (response, status) => {
            if (status === "OK") {
                directionsRenderer.setDirections(response);
                resolve(response);
            } else {
                reject(handleRouteError(status));
            }
        });
    });
};

const handleRouteError = (status) => {
    const errors = {
        'ZERO_RESULTS': "No route found. Try switching vehicle mode or checking if the route is accessible by your vehicle.",
        'NOT_FOUND': "One of the locations could not be identified.",
        'OVER_QUERY_LIMIT': "API usage limit reached. Check billing.",
        'REQUEST_DENIED': "Google Maps request denied. Check API activation.",
        'MAX_WAYPOINTS_EXCEEDED': "Too many stops! Please limit to 25 stops."
    };
    return new Error(errors[status] || `Route failed: ${status}`);
};

export const clearRoutes = () => {
    if (directionsRenderer) directionsRenderer.setDirections({ routes: [] });
};

export const selectRouteIndex = (response, index) => {
    if (!directionsRenderer || !response) return;
    directionsRenderer.setDirections(response);
    directionsRenderer.setRouteIndex(index);
};
