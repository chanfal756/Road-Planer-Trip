/**
 * Accident-Prone & High Risk Advisory Zones
 * Logic-based detection for route safety
 */
const RISK_ZONES = [
    { name: "Lahore Entry/Exit", location: { lat: 31.5204, lng: 74.3587 }, type: "Accident Hotspot", description: "High congestion and frequent merging accidents." },
    { name: "Islamabad Toll Plaza", location: { lat: 33.6844, lng: 73.0479 }, type: "Collision Zone", description: "Heavy vehicle merging; maintain safe distance." },
    { name: "Karachi Highway (Link Road)", location: { lat: 24.8607, lng: 67.0011 }, type: "High Risk Area", description: "Industrial traffic hub with frequent heavy truck movement." },
    { name: "M2 Motorway Salt Range", location: { lat: 32.7300, lng: 72.8000 }, type: "Dangerous Gradient", description: "Steep descents and sharp curves. Use engine braking." },
    { name: "Sukkur Bypass", location: { lat: 27.7131, lng: 68.8492 }, type: "Bottleneck", description: "Narrow passage with heavy oncoming traffic." },
    { name: "Babusar Top Pass", location: { lat: 35.0874, lng: 74.0272 }, type: "Extreme Terrain", description: "Oxygen levels low and extremely steep hairpins." },
    { name: "Lowari Tunnel Approach", location: { lat: 35.3125, lng: 71.8347 }, type: "Hazardous Path", description: "Prone to landslides during rain or snow." },
    { name: "Attabad Lake Road", location: { lat: 36.3126, lng: 74.8672 }, type: "Narrow Passage", description: "Potential rockfall and narrow winding roads." }
];

let riskMarkers = [];

/**
 * Checks if the route passes through any accident-prone zones
 * @param {google.maps.Map} map 
 * @param {google.maps.DirectionsRoute} route 
 * @returns {Array} List of detected risk zones
 */
export const checkRiskZones = (map, route) => {
    clearRiskMarkers();
    if (!route || !route.overview_path) return [];

    const path = route.overview_path;
    const detectedZones = [];

    RISK_ZONES.forEach(zone => {
        // Sample points along the path for performance
        // Higher resolution (every 20th point) for better detection
        for (let i = 0; i < path.length; i += 20) {
            const point = path[i];
            const distance = google.maps.geometry.spherical.computeDistanceBetween(
                new google.maps.LatLng(zone.location),
                point
            );

            // 10km radius for detection
            if (distance < 10000) { 
                addRiskMarker(map, zone);
                detectedZones.push(zone);
                break; 
            }
        }
    });

    return detectedZones;
};

const addRiskMarker = (map, zone) => {
    const marker = new google.maps.Marker({
        position: zone.location,
        map: map,
        icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 14,
            fillColor: "#ef4444", // red-500 for accident-prone
            fillOpacity: 1,
            strokeWeight: 4,
            strokeColor: "#fee2e2", // red-100
        },
        label: {
            text: "!",
            color: "white",
            fontWeight: "900",
            fontSize: "14px"
        },
        title: `ACCIDENT-PRONE: ${zone.name}`,
        zIndex: 999
    });

    const info = new google.maps.InfoWindow({
        content: `
            <div class="p-3 max-w-[200px]">
                <div class="text-[10px] font-bold text-red-500 uppercase tracking-widest mb-1">${zone.type}</div>
                <h3 class="font-bold text-slate-800 text-sm mb-1">${zone.name}</h3>
                <p class="text-[10px] text-slate-500 leading-snug">${zone.description}</p>
            </div>
        `
    });

    marker.addListener("click", () => info.open(map, marker));
    riskMarkers.push(marker);
};

export const clearRiskMarkers = () => {
    riskMarkers.forEach(m => m.setMap(null));
    riskMarkers = [];
};

