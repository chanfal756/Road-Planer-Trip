let map;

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

export const getMap = () => map;

export const setHighContrast = (enabled) => {
    if (!map) return;
    const styles = enabled ? [
        { "stylers": [{ "invert_lightness": true }, { "hue": "#0000ff" }, { "saturation": -100 }] }
    ] : [];
    map.setOptions({ styles });
};
