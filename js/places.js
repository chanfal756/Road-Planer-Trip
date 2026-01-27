let placesService;
let placeMarkers = [];

export const initPlacesService = (map) => {
    placesService = new google.maps.places.PlacesService(map);
};

export const findNearbyPlaces = (map, route) => {
    // Keep auto-discovery empty or minimal to avoid cluttering map
};

export const searchFuelStations = (map, route) => {
    clearPlaceMarkers();
    if (!route || !route.overview_path) return;

    const path = route.overview_path;
    // Sample points for better coverage
    const sampleIndices = [0.1, 0.3, 0.5, 0.7, 0.9];
    const samples = sampleIndices.map(idx => path[Math.floor((path.length - 1) * idx)]);

    samples.forEach(point => {
        const request = {
            location: point,
            radius: '12000', // 12km search
            type: 'gas_station'
        };

        placesService.nearbySearch(request, (results, status) => {
            if (status === google.maps.places.PlacesServiceStatus.OK && results) {
                results.slice(0, 3).forEach(place => createPlaceMarker(place, map, 'gas_station'));
            }
        });
    });
};


const createPlaceMarker = (place, map, type) => {
    if (!place.geometry || !place.geometry.location) return;

    const color = type === 'lodging' ? '#3b82f6' : '#f59e0b';
    const glyph = type === 'lodging' ? '🏨' : '⛽';

    const marker = new google.maps.Marker({
        map,
        position: place.geometry.location,
        title: place.name,
        icon: {
            path: google.maps.SymbolPath.CIRCLE,
            fillColor: color,
            fillOpacity: 1,
            strokeWeight: 2,
            strokeColor: '#FFFFFF',
            scale: 12
        },
        label: {
            text: glyph,
            fontSize: '12px',
            color: 'white'
        }
    });

    const infoWindow = new google.maps.InfoWindow({
        content: `
            <div class="p-4 max-w-[200px] font-sans">
                <div class="text-[10px] font-bold text-slate-400 uppercase mb-1">${type.replace('_', ' ')}</div>
                <h3 class="font-bold text-slate-800 text-sm mb-1">${place.name}</h3>
                <p class="text-[10px] text-slate-500 mb-2">${place.vicinity}</p>
                ${place.rating ? `<div class="text-xs font-bold text-blue-600">⭐ ${place.rating} / 5</div>` : ''}
            </div>
        `
    });

    marker.addListener("click", () => {
        infoWindow.open({ anchor: marker, map, shouldFocus: false });
    });

    placeMarkers.push(marker);
};

export const clearPlaceMarkers = () => {
    placeMarkers.forEach(marker => marker.setMap(null));
    placeMarkers = [];
};
