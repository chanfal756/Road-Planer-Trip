import { initMap, getMap, setHighContrast } from './map.js';
import { initRouteServices, calculateRoute, getDirectionsRenderer } from './route.js';
import { saveTrip, loadLastTrip, getHistory, clearHistory } from './storage.js';
import { calculateFuel } from './fuel.js';
import { initPlacesService, findNearbyPlaces, searchFuelStations } from './places.js';
import { toggleTraffic } from './traffic.js';
import { checkRiskZones } from './risk.js';

// New Modules
import { initI18n, t, formatDistance } from './i18n.js';
import { fetchWeatherForRoute, updateWeatherUI, fetchInitialWeather, updateRouteWeatherForecast } from './weather.js';
import { initAssistant, setAssistantData } from './assistant.js';
import { updateAnalytics, exportTrip } from './analytics.js';

// URL state
import { selectRouteIndex } from './route.js';

/**
 * APPLICATION CORE
 */

let activeTab = 'plan';
let stopsCount = 0;

const loadGoogleMaps = () => {
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    
    if (!apiKey || apiKey === 'YOUR_API_KEY') {
        showNotification("⚠️ API Key Missing! Check .env", "error");
        return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initApp&libraries=places,geometry&v=weekly`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
};

window.initApp = () => {
    const map = initMap();
    initPlacesService(map);
    initRouteServices();
    initI18n();
    initAssistant();
    setupAutocompleteForBasicInputs();
    fetchInitialWeather();
    
    // Listen for manual route changes (dragging)
    getDirectionsRenderer().addListener('directions_changed', () => {
        const result = getDirectionsRenderer().getDirections();
        if (result && result.routes[0]) {
            handleManualRouteUpdate(result.routes[0]);
        }
    });

    // Map click to set points
    map.addListener('click', (e) => {
        handleMapClick(e.latLng);
    });

    // Load state
    const history = getHistory();
    updateAnalytics(history);
    renderHistory();
    
    const last = loadLastTrip();
    if (last) restoreLastTrip(last);
    
    // Check for shared URL
    handleSharedUrl();

    setupNetworkListeners();
    console.log("RoadWizard Pro Initialized");
};

const handleSharedUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const start = params.get('start');
    const end = params.get('end');
    const stops = params.get('stops');

    if (start && end) {
        document.getElementById('start-input').value = start;
        document.getElementById('dest-input').value = end;
        
        if (stops) {
            const stopsArr = stops.split('|');
            stopsArr.forEach(s => {
                addStopInput();
                const inputs = document.querySelectorAll('#stops-container input');
                inputs[inputs.length - 1].value = s;
            });
        }
        
        // Auto-calculate after a short delay
        setTimeout(() => handleRouteGeneration({ preventDefault: () => {} }), 1000);
    }
};

const updateUrlParams = (start, end, waypoints) => {
    const params = new URLSearchParams();
    params.set('start', start);
    params.set('end', end);
    if (waypoints.length > 0) params.set('stops', waypoints.join('|'));
    
    const newRelativePathQuery = window.location.pathname + '?' + params.toString();
    history.pushState(null, '', newRelativePathQuery);
};

/**
 * UI EVENT LISTENERS
 */
document.addEventListener('DOMContentLoaded', () => {
    loadGoogleMaps();

    // Tab Switching
    document.querySelectorAll('[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Multi-stop Management
    const addStopBtn = document.getElementById('add-stop-btn');
    if (addStopBtn) {
        addStopBtn.addEventListener('click', addStopInput);
    }

    // Form Submission
    const form = document.getElementById('route-form');
    if (form) {
        form.addEventListener('submit', handleRouteGeneration);
    }

    // Traffic Toggle
    document.getElementById('traffic-toggle')?.addEventListener('change', (e) => {
        toggleTraffic(getMap(), e.target.checked);
        document.getElementById('traffic-status').innerText = e.target.checked ? "On" : "Live";
    });

    // High Contrast
    document.getElementById('hc-toggle')?.addEventListener('click', () => {
        const isHC = document.body.classList.toggle('high-contrast');
        setHighContrast(isHC);
    });

    // Actions
    document.getElementById('clear-history-btn')?.addEventListener('click', () => {
        if (confirm("Clear all trip history?")) {
            clearHistory();
            renderHistory();
            updateAnalytics([]);
        }
    });

    document.getElementById('save-trip-btn')?.addEventListener('click', saveCurrentTrip);
    document.getElementById('export-trip-btn')?.addEventListener('click', () => {
        const last = loadLastTrip();
        if (last) exportTrip(last);
    });

    document.getElementById('find-fuel-btn')?.addEventListener('click', () => {
        const results = getDirectionsRenderer().getDirections();
        if (results && results.routes[0]) {
            searchFuelStations(getMap(), results.routes[0]);
            showNotification("Scanning for fuel stations...", "success");
        } else {
            showNotification("Please calculate a route first.", "warning");
        }
    });

    // Mobile View Toggle
    const viewToggle = document.getElementById('view-toggle');
    const sidebar = document.getElementById('sidebar');
    if (viewToggle && sidebar) {
        viewToggle.addEventListener('click', () => {
            const isMapVisible = sidebar.classList.contains('-translate-x-full');
            if (isMapVisible) {
                // Show Sidebar
                sidebar.classList.remove('-translate-x-full');
                document.getElementById('toggle-icon').innerText = '🗺️';
                document.getElementById('toggle-text').innerText = 'Show Map';
            } else {
                sidebar.classList.add('-translate-x-full');
                document.getElementById('toggle-icon').innerText = '📝';
                document.getElementById('toggle-text').innerText = 'Show Plan';
            }
        });
    }
});

/**
 * CORE FUNCTIONALITY
 */

const switchTab = (tabId) => {
    activeTab = tabId;
    document.querySelectorAll('section[id^="tab-"]').forEach(s => s.classList.add('hidden'));
    document.getElementById(`tab-${tabId}`).classList.remove('hidden');
    
    document.querySelectorAll('[data-tab]').forEach(b => {
        const isActive = b.dataset.tab === tabId;
        b.classList.toggle('border-primary', isActive);
        b.classList.toggle('text-primary', isActive);
        b.classList.toggle('border-transparent', !isActive);
        b.classList.toggle('text-slate-500', !isActive);
        b.setAttribute('aria-selected', isActive);
    });
};

const addStopInput = () => {
    if (stopsCount >= 5) return showNotification("Maximum 5 waypoints allowed.", "warning");
    
    stopsCount++;
    const container = document.getElementById('stops-container');
    const id = `stop-${stopsCount}`;
    
    const div = document.createElement('div');
    div.className = "relative animate-fade-in";
    div.id = `stop-group-${stopsCount}`;
    div.innerHTML = `
        <div class="flex items-center gap-2">
            <span class="text-slate-300 text-lg w-6 text-center">○</span>
            <input type="text" id="${id}" placeholder="Intermediate Stop" class="w-full bg-slate-50 border-0 focus:ring-2 focus:ring-blue-400 rounded-xl px-4 py-2 text-xs font-bold transition-all" aria-label="Waypoint">
            <button type="button" class="text-slate-300 hover:text-red-500 transition-colors px-2" onclick="this.parentElement.parentElement.remove()">×</button>
        </div>
    `;
    container.appendChild(div);
    setupAutocomplete(document.getElementById(id));
};

/**
 * Calculates sum of all segments in a route (multiple stops)
 */
const calculateRouteStats = (route) => {
    let meters = 0;
    let seconds = 0;
    route.legs.forEach(leg => {
        meters += leg.distance.value;
        seconds += leg.duration.value;
    });

    const km = meters / 1000;
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    
    return {
        km,
        distanceText: formatDistance(km),
        durationText: hrs > 0 ? `${hrs}h ${mins}m` : `${mins} min`
    };
};

async function handleRouteGeneration(e) {
    e.preventDefault();
    const btn = document.getElementById('calc-btn');
    const originalText = btn.innerText;
    
    try {
        btn.innerText = 'CALCULATING...';
        btn.disabled = true;

        const start = document.getElementById('start-input').value;
        const end = document.getElementById('dest-input').value;
        const optimization = document.getElementById('route-optimize').value;
        
        // Collect waypoints
        const waypoints = [];
        document.querySelectorAll('#stops-container input').forEach(inp => {
            if (inp.value) waypoints.push(inp.value);
        });

        // Determine options based on optimization choice
        let routeOptions = { optimizeWaypoints: true };
        
        if (optimization === 'fastest') {
            routeOptions.useTraffic = true;
        } else if (optimization === 'shortest') {
            // For shortest, we want alternatives to compare
            routeOptions.provideRouteAlternatives = true;
        } else if (optimization === 'eco') {
            routeOptions.optimizeWaypoints = true;
        }

        const response = await calculateRoute(start, end, waypoints, routeOptions);
        
        // If there's only one route, it might be due to waypoint constraints
        if (response.routes.length === 1 && waypoints.length > 0) {
            console.log("Only one logical route found for these waypoints.");
        }

        // Find best route based on optimization
        let routeIndex = 0;
        if (optimization === 'shortest') {
            let minDist = Infinity;
            response.routes.forEach((r, i) => {
                const totalDist = r.legs.reduce((sum, leg) => sum + leg.distance.value, 0);
                if (totalDist < minDist) {
                    minDist = totalDist;
                    routeIndex = i;
                }
            });
        } else if (optimization === 'eco') {
            // Eco: Combine distance and duration (simplified model)
            let minScore = Infinity;
            response.routes.forEach((r, i) => {
                const totalDistKm = r.legs.reduce((sum, leg) => sum + leg.distance.value, 0) / 1000;
                const durationHrs = r.legs.reduce((sum, leg) => sum + leg.duration.value, 0) / 3600;
                // Score favors distance but penalizes extreme time
                const score = totalDistKm + (durationHrs * 12); 
                if (score < minScore) {
                    minScore = score;
                    routeIndex = i;
                }
            });
        } else {
            // Fastest - find minimum duration
            let minDuration = Infinity;
            response.routes.forEach((r, i) => {
                const duration = r.legs.reduce((sum, leg) => sum + leg.duration.value, 0);
                if (duration < minDuration) {
                    minDuration = duration;
                    routeIndex = i;
                }
            });
        }

        const route = response.routes[routeIndex];
        const stats = calculateRouteStats(route);

        // Update Directions Renderer to show the selected route index
        selectRouteIndex(response, routeIndex);

        // Update Results UI
        document.getElementById('results').classList.remove('opacity-0');
        document.getElementById('distance-display').innerText = stats.distanceText;
        document.getElementById('duration-display').innerText = stats.durationText;

        // Fuel
        const fuelAvg = parseFloat(document.getElementById('fuel-avg').value) || 12;
        const fuelPrice = parseFloat(document.getElementById('fuel-price').value) || 0;
        const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, end);
        if (fuelResult) {
            document.getElementById('fuel-cost-display').innerText = `Rs. ${fuelResult.totalCost}`;
            document.getElementById('fuel-liters-display').innerText = `${fuelResult.fuelUsed} L`;
            document.getElementById('fuel-summary').classList.remove('hidden');
        }

        // Accident-Prone Zone Detection
        const detectedRisks = checkRiskZones(getMap(), route);
        updateRiskUI(detectedRisks);

        // Update URL
        updateUrlParams(start, end, waypoints);

        // Render Alternatives and highlight selected
        renderAlternatives(response, routeIndex);

        // Weather
        const weather = await fetchWeatherForRoute(route.overview_path);
        updateWeatherUI(weather);
        
        // Update Route Weather Forecast (iPhone Style)
        updateRouteWeatherForecast(weather, {
            startAddress: start,
            endAddress: end
        });

        // Update Analytics Preview
        updateAnalytics(getHistory(), {
            start: start,
            end: end,
            distance: stats.distanceText,
            duration: stats.durationText
        });

        // AI Assistant
        setAssistantData({
            end: end,
            distance: stats.distanceText,
            duration: stats.durationText,
            fuelUsed: fuelResult?.fuelUsed,
            fuelCost: fuelResult?.totalCost,
            risks: detectedRisks
        });

        showNotification("Route generated successfully!", "success");
    } catch (err) {
        showNotification(err.message, "error");
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
}

const renderAlternatives = (response, selectedIndex = 0) => {
    const list = document.getElementById('alternatives-list');
    const container = document.getElementById('alternatives-container');
    
    if (response.routes.length <= 1) {
        container.classList.add('hidden');
        return;
    }

    container.classList.remove('hidden');
    const optimization = document.getElementById('route-optimize').value;
    
    // Find fastest and shortest indices for labeling
    let fastestIdx = 0;
    let shortestIdx = 0;
    let minDur = Infinity;
    let minDist = Infinity;

    response.routes.forEach((r, i) => {
        const s = calculateRouteStats(r);
        const dur = r.legs.reduce((sum, leg) => sum + leg.duration.value, 0);
        if (dur < minDur) { minDur = dur; fastestIdx = i; }
        if (s.km < minDist) { minDist = s.km; shortestIdx = i; }
    });

    list.innerHTML = response.routes.map((r, i) => {
        const stats = calculateRouteStats(r);
        const isCurrentlySelected = i === selectedIndex;
        
        let label = "Alternative";
        const isFastest = (i === fastestIdx);
        const isShortest = (i === shortestIdx);

        if (isFastest && isShortest) label = "Optimal Path";
        else if (isFastest) label = "Fastest";
        else if (isShortest) label = "Shortest";
        
        if (optimization === 'eco' && i === shortestIdx) label = "Eco Efficient";

        return `
            <div data-route-index="${i}" class="min-w-[120px] p-3 rounded-xl border-2 transition-all cursor-pointer flex flex-col items-center ${isCurrentlySelected ? 'border-primary bg-blue-50' : 'border-slate-100 bg-white hover:border-slate-200'}" onclick="window.selectAltRoute(${i})">
                <span class="text-[8px] font-bold text-slate-400 uppercase">${label}</span>
                <span class="text-xs font-bold text-slate-700">${stats.durationText}</span>
                <span class="text-[9px] text-slate-500">${stats.distanceText}</span>
            </div>
        `;
    }).join('');

    // Update the selectAltRoute to handle UI updates
    window.selectAltRoute = (index) => {
        selectRouteIndex(response, index);
        
        // Update UI selection state
        document.querySelectorAll('[data-route-index]').forEach(el => {
            const idx = parseInt(el.dataset.routeIndex);
            el.classList.toggle('border-primary', idx === index);
            el.classList.toggle('bg-blue-50', idx === index);
            el.classList.toggle('border-slate-100', idx !== index);
            el.classList.toggle('bg-white', idx !== index);
        });

        // Update main displays
        const stats = calculateRouteStats(response.routes[index]);
        document.getElementById('distance-display').innerText = stats.distanceText;
        document.getElementById('duration-display').innerText = stats.durationText;

        // Re-calculate fuel
        const fuelAvg = parseFloat(document.getElementById('fuel-avg').value) || 12;
        const fuelPrice = parseFloat(document.getElementById('fuel-price').value) || 0;
        const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, document.getElementById('dest-input').value);
        if (fuelResult) {
            document.getElementById('fuel-cost-display').innerText = `Rs. ${fuelResult.totalCost}`;
            document.getElementById('fuel-liters-display').innerText = `${fuelResult.fuelUsed} L`;
        }

        // Update Weather for different route
        fetchWeatherForRoute(response.routes[index].overview_path).then(w => {
            updateWeatherUI(w);
            updateRouteWeatherForecast(w, {
                startAddress: document.getElementById('start-input').value,
                endAddress: document.getElementById('dest-input').value
            });
        });

        // Update Assistant
        setAssistantData({
            end: document.getElementById('dest-input').value,
            distance: stats.distanceText,
            duration: stats.durationText,
            fuelUsed: fuelResult?.fuelUsed,
            fuelCost: fuelResult?.totalCost,
            risks: detectedRisks
        });

        // Update Risk Zones for different route
        const detectedRisks = checkRiskZones(getMap(), response.routes[index]);
        updateRiskUI(detectedRisks);
    };
};

/**
 * HELPERS
 */

const setupAutocompleteForBasicInputs = () => {
    setupAutocomplete(document.getElementById('start-input'));
    setupAutocomplete(document.getElementById('dest-input'));
};

const setupAutocomplete = (el) => {
    if (!el) return;
    const ac = new google.maps.places.Autocomplete(el, { fields: ["formatted_address", "geometry", "name"] });
    ac.bindTo('bounds', getMap());
};

const renderHistory = () => {
    const list = document.getElementById('saved-trips-list');
    const history = getHistory();
    
    if (history.length === 0) {
        list.innerHTML = '<div class="text-center py-12 text-slate-400 text-xs text-balance">No stored journeys yet. Your adventures will appear here.</div>';
        return;
    }

    list.innerHTML = history.reverse().map(trip => `
        <div class="p-4 bg-slate-50 rounded-2xl border border-slate-100 hover:border-blue-200 transition-all group cursor-pointer" onclick="window.restoreTrip('${trip.id}')">
            <div class="flex items-center justify-between mb-2">
                <span class="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">${trip.distance}</span>
                <span class="text-[8px] text-slate-400 font-bold uppercase">${new Date(trip.date).toLocaleDateString()}</span>
            </div>
            <div class="text-xs font-bold text-slate-700 mb-1 group-hover:text-blue-700 transition-colors">→ ${trip.end}</div>
            <div class="text-[10px] text-slate-400 font-medium">${trip.start}</div>
        </div>
    `).join('');
};

const saveCurrentTrip = () => {
    const start = document.getElementById('start-input').value;
    const end = document.getElementById('dest-input').value;
    const dist = document.getElementById('distance-display').innerText;
    
    if (dist === '--') return showNotification("Calculate a route first!", "warning");

    const trip = {
        id: Date.now().toString(),
        start,
        end,
        distance: dist,
        duration: document.getElementById('duration-display').innerText,
        fuelCost: document.getElementById('fuel-cost-display').innerText
    };

    saveTrip(trip).then(() => {
        showNotification("Trip saved to history!", "success");
        renderHistory();
        updateAnalytics(getHistory());
    });
};

const setupNetworkListeners = () => {
    const updateStatus = () => {
        document.body.classList.toggle('is-offline', !navigator.onLine);
        if (!navigator.onLine) showNotification("You are offline. Only cached data is available.", "warning");
    };
    window.addEventListener('online', updateStatus);
    window.addEventListener('offline', updateStatus);
    updateStatus();
};

const showNotification = (msg, type) => {
    const toast = document.createElement('div');
    const colors = {
        success: 'bg-emerald-600',
        error: 'bg-red-600',
        warning: 'bg-orange-500'
    }[type] || 'bg-slate-800';

    toast.className = `fixed bottom-24 left-1/2 -translate-x-1/2 z-[100] ${colors} text-white px-6 py-3 rounded-2xl text-xs font-bold shadow-2xl animate-slide-in flex items-center gap-2`;
    toast.innerHTML = `<span>${type === 'success' ? '✓' : 'ℹ'}</span> ${msg}`;
    
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translate(-50%, 20px)';
        setTimeout(() => toast.remove(), 500);
    }, 3000);
};

// Global for history onclick
window.restoreTrip = (id) => {
    const trip = getHistory().find(t => t.id === id);
    if (trip) {
        document.getElementById('start-input').value = trip.start;
        document.getElementById('dest-input').value = trip.end;
        switchTab('plan');
        handleRouteGeneration({ preventDefault: () => {} });
    }
};

const restoreLastTrip = (trip) => {
    document.getElementById('start-input').value = trip.start;
    document.getElementById('dest-input').value = trip.end;
};

/**
 * Interactive Map Handlers
 */

const handleManualRouteUpdate = (route) => {
    const stats = calculateRouteStats(route);
    const end = document.getElementById('dest-input').value;

    // Update Results UI
    document.getElementById('results').classList.remove('opacity-0');
    document.getElementById('distance-display').innerText = stats.distanceText;
    document.getElementById('duration-display').innerText = stats.durationText;

    // Fuel Re-calculation
    const fuelAvg = parseFloat(document.getElementById('fuel-avg').value) || 12;
    const fuelPrice = parseFloat(document.getElementById('fuel-price').value) || 0;
    const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, end);
    
    if (fuelResult) {
        document.getElementById('fuel-cost-display').innerText = `Rs. ${fuelResult.totalCost}`;
        document.getElementById('fuel-liters-display').innerText = `${fuelResult.fuelUsed} L`;
        document.getElementById('fuel-summary').classList.remove('hidden');
    }

    // Weather Update for new path
    fetchWeatherForRoute(route.overview_path).then(w => {
        updateWeatherUI(w);
        updateRouteWeatherForecast(w, {
            startAddress: document.getElementById('start-input').value,
            endAddress: document.getElementById('dest-input').value
        });
    });

    // Risk Check for new path
    const detectedRisks = checkRiskZones(getMap(), route);
    updateRiskUI(detectedRisks);

    // AI Assistant Update
    setAssistantData({
        end: document.getElementById('dest-input').value,
        distance: stats.distanceText,
        duration: stats.durationText,
        risks: detectedRisks
    });

    // Analytics Update
    updateAnalytics(getHistory(), {
        start: document.getElementById('start-input').value,
        end: end,
        distance: stats.distanceText,
        duration: stats.durationText
    });
};

const updateRiskUI = (detectedZones) => {
    const riskContainer = document.getElementById('risk-alerts');
    const advisoryText = document.getElementById('advisory-text');
    const title = document.getElementById('smart-advisory-title');

    if (!detectedZones || detectedZones.length === 0) {
        riskContainer.classList.add('hidden');
        return;
    }

    riskContainer.classList.remove('hidden');
    
    // Create a summarized warning
    const zoneNames = detectedZones.map(z => z.name).join(', ');
    title.innerHTML = `⚠️ Accident-Prone Zones Detected (${detectedZones.length})`;
    
    if (detectedZones.length === 1) {
        advisoryText.innerHTML = `Caution: Passing through <strong>${detectedZones[0].name}</strong>. ${detectedZones[0].description}`;
    } else {
        advisoryText.innerHTML = `Route passes through <strong>${detectedZones.length} high-risk zones</strong>: ${zoneNames}. Exercise extreme caution and maintain safe speeds.`;
    }

    // Add a pulsing animation to catch attention
    riskContainer.classList.add('animate-pulse');
    setTimeout(() => riskContainer.classList.remove('animate-pulse'), 3000);
};

const handleMapClick = (latLng) => {
    const startInput = document.getElementById('start-input');
    const destInput = document.getElementById('dest-input');
    const geocoder = new google.maps.Geocoder();

    geocoder.geocode({ location: latLng }, (results, status) => {
        if (status === "OK" && results[0]) {
            const address = results[0].formatted_address;
            
            if (!startInput.value) {
                startInput.value = address;
                showNotification("Start point set from map", "success");
            } else if (!destInput.value) {
                destInput.value = address;
                destInput.dispatchEvent(new Event('input')); // Trigger autocomplete listeners if any
                destInput.value = address;
                showNotification("Destination set from map", "success");
                handleRouteGeneration({ preventDefault: () => {} });
            } else {
                // If both filled, add a stop
                addStopInput();
                const inputs = document.querySelectorAll('#stops-container input');
                const lastInput = inputs[inputs.length - 1];
                if (lastInput) {
                    lastInput.value = address;
                    showNotification("Stop added from map", "success");
                    handleRouteGeneration({ preventDefault: () => {} });
                }
            }
        }
    });
};

