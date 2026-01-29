let map;
let navMap;
let userMarker;

export const initMap = () => {
    const pakistanCenter = { lat: 30.3753, lng: 69.3451 };
    
    const premiumStyles = [
        {
            "featureType": "all",
            "elementType": "labels.text.fill",
            "stylers": [{ "color": "#475569" }]
        },
        {
            "featureType": "water",
            "elementType": "geometry",
            "stylers": [{ "color": "#e2e8f0" }]
        }
    ];

    map = new google.maps.Map(document.getElementById("map"), {
        center: pakistanCenter,
        zoom: 6,
        mapTypeControl: false,
        fullscreenControl: false,
        streetViewControl: false,
        styles: premiumStyles,
        gestureHandling: "greedy", // Better for embedded apps
        clickableIcons: false
    });

    console.log("Premium Map Loaded");
    return map;
};

export const initNavMap = () => {
    const navStyles = [
        { "elementType": "geometry", "stylers": [{ "color": "#242f3e" }] },
        { "elementType": "labels.text.stroke", "stylers": [{ "color": "#242f3e" }] },
        { "elementType": "labels.text.fill", "stylers": [{ "color": "#746855" }] },
        { "featureType": "road", "elementType": "geometry", "stylers": [{ "color": "#38414e" }] },
        { "featureType": "road", "elementType": "geometry.stroke", "stylers": [{ "color": "#212a37" }] },
        { "featureType": "road.highway", "elementType": "geometry", "stylers": [{ "color": "#746855" }] },
        { "featureType": "water", "elementType": "geometry", "stylers": [{ "color": "#17263c" }] }
    ];

    navMap = new google.maps.Map(document.getElementById("navigation-map"), {
        zoom: 18,
        tilt: 45,
        heading: 0,
        center: { lat: 30.3753, lng: 69.3451 },
        mapTypeId: google.maps.MapTypeId.ROADMAP,
        disableDefaultUI: true,
        styles: navStyles,
        gestureHandling: "greedy",
        backgroundColor: "#1a1c1e"
    });

    userMarker = new google.maps.Marker({
        position: null,
        map: navMap,
        flat: true,
        optimized: true,
        icon: {
            path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
            scale: 8,
            fillColor: "#3b82f6",
            fillOpacity: 1,
            strokeWeight: 3,
            strokeColor: "#ffffff",
            rotation: 0
        }
    });

    return { navMap, userMarker };
};

export const updateNavCamera = (pos, heading = 0) => {
    if (!navMap) return;
    navMap.panTo(pos);
    if (heading !== 0) navMap.setHeading(heading);
};

export const updateUserMarker = (pos, heading = 0) => {
    if (!userMarker) return;
    userMarker.setPosition(pos);
    const icon = userMarker.getIcon();
    icon.rotation = heading;
    userMarker.setIcon(icon);
};

export const recenterNavMap = (pos) => {
    if (!navMap) return;
    navMap.panTo(pos);
    navMap.setZoom(18);
};

export const getMap = () => map;
export const getNavMap = () => navMap;

export const setDarkMode = (enabled) => {
    if (!map) return;
    const darkStyles = [
        { "elementType": "geometry", "stylers": [{ "color": "#242f3e" }] },
        { "elementType": "labels.text.stroke", "stylers": [{ "color": "#242f3e" }] },
        { "elementType": "labels.text.fill", "stylers": [{ "color": "#746855" }] },
        { "featureType": "administrative.locality", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
        { "featureType": "poi", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
        { "featureType": "poi.park", "elementType": "geometry", "stylers": [{ "color": "#263c3f" }] },
        { "featureType": "poi.park", "elementType": "labels.text.fill", "stylers": [{ "color": "#6b9a76" }] },
        { "featureType": "road", "elementType": "geometry", "stylers": [{ "color": "#38414e" }] },
        { "featureType": "road", "elementType": "geometry.stroke", "stylers": [{ "color": "#212a37" }] },
        { "featureType": "road", "elementType": "labels.text.fill", "stylers": [{ "color": "#9ca5b3" }] },
        { "featureType": "road.highway", "elementType": "geometry", "stylers": [{ "color": "#746855" }] },
        { "featureType": "road.highway", "elementType": "geometry.stroke", "stylers": [{ "color": "#1f2835" }] },
        { "featureType": "road.highway", "elementType": "labels.text.fill", "stylers": [{ "color": "#f3d19c" }] },
        { "featureType": "transit", "elementType": "geometry", "stylers": [{ "color": "#2f3948" }] },
        { "featureType": "transit.station", "elementType": "labels.text.fill", "stylers": [{ "color": "#d59563" }] },
        { "featureType": "water", "elementType": "geometry", "stylers": [{ "color": "#17263c" }] },
        { "featureType": "water", "elementType": "labels.text.fill", "stylers": [{ "color": "#515c6d" }] },
        { "featureType": "water", "elementType": "labels.text.stroke", "stylers": [{ "color": "#17263c" }] }
    ];
    
    map.setOptions({ styles: enabled ? darkStyles : [] });
};

export const setHighContrast = (enabled) => {
    if (!map) return;
    const styles = enabled ? [
        { "stylers": [{ "invert_lightness": true }, { "hue": "#0000ff" }, { "saturation": -100 }] }
    ] : [];
    map.setOptions({ styles });
};
