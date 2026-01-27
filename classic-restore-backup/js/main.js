
let map, directionsService, directionsRenderer, autocompleteStart, autocompleteDest;
let stopsCount = 0;

// Utility functions
const formatDistance = (km) => km >= 1 ? `${km.toFixed(1)} km` : `${(km * 1000).toFixed(0)} m`;

const showNotification = (message, type) => {
    const notif = document.getElementById('notification');
    if (!notif) return;
    notif.innerText = message;
    notif.className = type === 'success' ? 'notification-success' : 'notification-error';
    notif.style.display = 'block';
    setTimeout(() => { notif.style.display = 'none'; }, 3000);
};

const initApp = () => {
    console.log("Initializing Smart Journey Planner...");
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    
    if (!apiKey || apiKey === 'YOUR_API_KEY') {
        showNotification("⚠️ API Key Missing! Check .env", "error");
        return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry&callback=initMap`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
};

window.initMap = () => {
    const pakistan = { lat: 30.3753, lng: 69.3451 };
    
    map = new google.maps.Map(document.getElementById('map'), {
        zoom: 6,
        center: pakistan,
        disableDefaultUI: true,
        zoomControl: true,
        styles: [
            { "featureType": "administrative", "elementType": "labels.text.fill", "stylers": [{ "color": "#444444" }] },
            { "featureType": "landscape", "elementType": "all", "stylers": [{ "color": "#f2f2f2" }] }
        ]
    });

    directionsService = new google.maps.DirectionsService();
    directionsRenderer = new google.maps.DirectionsRenderer({
        map: map,
        polylineOptions: { strokeColor: '#3b82f6', strokeWeight: 6, strokeOpacity: 0.8 }
    });

    setupAutocomplete();
    restoreLastTrip();
};

const setupAutocomplete = (input = null) => {
    if (input) {
        new google.maps.places.Autocomplete(input).bindTo('bounds', map);
        return;
    }
    const startInput = document.getElementById('start-input');
    const destInput = document.getElementById('dest-input');
    autocompleteStart = new google.maps.places.Autocomplete(startInput);
    autocompleteDest = new google.maps.places.Autocomplete(destInput);
    autocompleteStart.bindTo('bounds', map);
    autocompleteDest.bindTo('bounds', map);
};

const addStopInput = () => {
    if (stopsCount >= 5) return showNotification("Maximum 5 stops allowed", "error");
    
    stopsCount++;
    const container = document.getElementById('stops-container');
    const id = `stop-${stopsCount}`;
    
    const div = document.createElement('div');
    div.id = `stop-group-${stopsCount}`;
    div.className = "relative flex items-center";
    div.innerHTML = `
        <input type="text" id="${id}" placeholder="Stop address" 
            class="w-full p-3 pr-10 border-2 border-slate-100 rounded-lg text-xs font-bold outline-none focus:border-blue-400">
        <button type="button" class="absolute right-3 text-gray-300 hover:text-red-500 font-bold" 
            onclick="document.getElementById('stop-group-${stopsCount}').remove()">×</button>
    `;
    container.appendChild(div);
    setupAutocomplete(document.getElementById(id));
};

const fetchWeather = async (lat, lng) => {
    const key = import.meta.env.VITE_OPENWEATHER_API_KEY;
    if (!key || key === 'YOUR_WEATHER_KEY') return null;
    try {
        const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&appid=${key}&units=metric`);
        return await res.json();
    } catch (e) { return null; }
};

const updateWeatherUI = async (location) => {
    const geocoder = new google.maps.Geocoder();
    geocoder.geocode({ address: location }, async (results, status) => {
        if (status === 'OK') {
            const loc = results[0].geometry.location;
            const data = await fetchWeather(loc.lat(), loc.lng());
            if (data) {
                document.getElementById('weather-text').innerText = `${Math.round(data.main.temp)}°C ${data.weather[0].main}`;
                const condition = data.weather[0].main.toLowerCase();
                let emoji = '🌤️';
                if (condition.includes('cloud')) emoji = '☁️';
                else if (condition.includes('rain')) emoji = '🌧️';
                else if (condition.includes('sun') || condition.includes('clear')) emoji = '☀️';
                document.getElementById('weather-icon').innerText = emoji;
            }
        }
    });
};

const calculateRoute = async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-calculate');
    const start = document.getElementById('start-input').value;
    const dest = document.getElementById('dest-input').value;
    const vehicle = document.getElementById('vehicle-mode').value;
    const optimize = document.getElementById('route-optimize').value;

    if (!start || !dest) return showNotification("Please enter origin and destination", "error");

    btn.innerText = "Processing...";
    btn.disabled = true;

    const waypoints = [];
    document.querySelectorAll('#stops-container input').forEach(input => {
        if (input.value) waypoints.push({ location: input.value, stopover: true });
    });

    const request = {
        origin: start,
        destination: dest,
        waypoints: waypoints,
        optimizeWaypoints: optimize === 'fastest',
        travelMode: vehicle === 'car' ? 'DRIVING' : 'BICYCLING'
    };

    directionsService.route(request, (result, status) => {
        btn.innerText = "Build My Journey 🚀";
        btn.disabled = false;

        if (status === 'OK') {
            directionsRenderer.setDirections(result);
            const route = result.routes[0];
            let totalDist = 0;
            let totalDur = 0;

            route.legs.forEach(leg => {
                totalDist += leg.distance.value;
                totalDur += leg.duration.value;
            });

            const km = totalDist / 1000;
            const mins = Math.round(totalDur / 60);

            document.getElementById('distance-display').innerText = formatDistance(km);
            document.getElementById('duration-display').innerText = mins > 60 ? `${Math.floor(mins/60)}h ${mins%60}m` : `${mins} mins`;

            // Fuel Calculation
            const fuelAvg = parseFloat(document.getElementById('fuel-avg').value) || 12;
            const fuelPrice = parseFloat(document.getElementById('fuel-price').value) || 280;
            const fuelUsed = km / fuelAvg;
            const totalCost = Math.round(fuelUsed * fuelPrice);
            document.getElementById('fuel-cost-display').innerText = `Rs. ${totalCost.toLocaleString()}`;

            document.getElementById('results').style.display = 'block';
            updateWeatherUI(dest);
            saveTrip(start, dest, waypoints);
            showNotification("Route Optimized Successfully!", "success");
        } else {
            showNotification("Route not found. Check addresses.", "error");
        }
    });
};

const saveTrip = (start, dest, waypoints) => {
    const data = { start, dest, waypoints: waypoints.map(w => w.location) };
    localStorage.setItem('last_trip_classic', JSON.stringify(data));
};

const restoreLastTrip = () => {
    const saved = localStorage.getItem('last_trip_classic');
    if (!saved) return;
    const data = JSON.parse(saved);
    document.getElementById('start-input').value = data.start;
    document.getElementById('dest-input').value = data.dest;
    data.waypoints.forEach(w => {
        addStopInput();
        const inputs = document.querySelectorAll('#stops-container input');
        inputs[inputs.length - 1].value = w;
    });
};

// Listeners
document.addEventListener('DOMContentLoaded', initApp);
document.getElementById('route-form').addEventListener('submit', calculateRoute);
document.getElementById('add-stop-btn').addEventListener('click', addStopInput);

window.initMap = window.initMap; // Expose for callback
