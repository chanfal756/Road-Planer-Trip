/**
 * Speed Camera & Police Zone Awareness Module
 * Real-time detection and alerting for safety markers.
 */

let safetyMarkers = [];
let safetyData = [];
let isEnabled = true;

/**
 * Load safety dataset from JSON
 */
export const initSafetyService = async () => {
    try {
        const response = await fetch('./data/safety_data.json');
        if (!response.ok) throw new Error("Failed to load safety data");
        safetyData = await response.json();
        console.log("Safety dataset loaded:", safetyData.length, "points found.");
    } catch (error) {
        console.error("Safety Service Initialization Error:", error);
        safetyData = [];
    }
};

/**
 * Checks if the route passes near any safety markers
 * @param {google.maps.Map} map 
 * @param {google.maps.DirectionsRoute} route 
 * @returns {Array} List of detected safety points
 */
export const checkSafetyPoints = (map, route) => {
    clearSafetyMarkers();
    if (!isEnabled || !route || !route.overview_path || safetyData.length === 0) return [];

    const path = route.overview_path;
    const detectedPoints = [];
    const radius = 500; // 500 meters detection radius

    safetyData.forEach(point => {
        let found = false;
        let minDist = radius;
        let pointIndex = -1;

        // Sample the path to find the exact minimum distance
        for (let i = 0; i < path.length; i++) {
            const dist = google.maps.geometry.spherical.computeDistanceBetween(
                new google.maps.LatLng(point.location),
                path[i]
            );
            if (dist < minDist) {
                minDist = dist;
                pointIndex = i;
                found = true;
            }
        }

        if (found) {
            // Calculate distance along the path to this point
            let distanceAlongPath = 0;
            for (let j = 0; j < pointIndex; j++) {
                distanceAlongPath += google.maps.geometry.spherical.computeDistanceBetween(
                    path[j],
                    path[j + 1]
                );
            }

            const detectedPoint = {
                ...point,
                distance: distanceAlongPath / 1000 // Convert to KM
            };

            addSafetyMarker(map, detectedPoint);
            detectedPoints.push(detectedPoint);
        }
    });

    // Sort by distance from start
    return detectedPoints.sort((a, b) => a.distance - b.distance);
};

const addSafetyMarker = (map, point) => {
    const isCamera = point.type === 'speed_camera';
    
    const marker = new google.maps.Marker({
        position: point.location,
        map: map,
        icon: {
            path: isCamera 
                ? "M12,9L15,11L12,13M5,5V19H19V5H5M7,7H17V17H7V7Z" // Simple Camera-like SVG path
                : "M12,2L4.5,20.29L5.21,21L12,18L18.79,21L19.5,20.29L12,2Z", // Shield-like SVG path
            fillColor: isCamera ? "#3b82f6" : "#1e293b",
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: "#ffffff",
            scale: 1.5,
            anchor: new google.maps.Point(12, 12)
        },
        title: point.description,
        zIndex: 1000
    });

    const info = new google.maps.InfoWindow({
        content: `
            <div class="p-3 max-w-[200px] font-sans">
                <div class="text-[10px] font-bold ${isCamera ? 'text-blue-600' : 'text-slate-800'} uppercase tracking-widest mb-1">
                    ${isCamera ? '📸 Speed Camera' : '👮 Police Checkpoint'}
                </div>
                <h3 class="font-bold text-slate-800 text-sm mb-1">${point.description}</h3>
                ${point.speed_limit ? `<div class="bg-red-50 text-red-600 text-[10px] font-black px-2 py-0.5 rounded-full inline-block border border-red-100">LIMIT: ${point.speed_limit} km/h</div>` : ''}
            </div>
        `
    });

    marker.addListener("click", () => info.open(map, marker));
    safetyMarkers.push(marker);
};

export const clearSafetyMarkers = () => {
    safetyMarkers.forEach(m => m.setMap(null));
    safetyMarkers = [];
};

export const toggleSafetyVisibility = (visible) => {
    isEnabled = visible;
    if (!visible) {
        clearSafetyMarkers();
    }
};

export const getSafetyStatus = () => isEnabled;
