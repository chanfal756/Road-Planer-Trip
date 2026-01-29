
import { initMap, getMap, setHighContrast, setDarkMode, initNavMap, updateUserMarker, recenterNavMap, getNavMap, updateNavCamera } from './map.js';
import { initRouteServices, calculateRoute, getDirectionsRenderer } from './route.js';
import { saveTrip, loadLastTrip, getHistory, clearHistory, updateTrip, deleteTrip, getSharedTrip } from './storage.js';
import { calculateFuel } from './fuel.js';
import { initPlacesService, findNearbyPlaces, searchFuelStations } from './places.js';
import { toggleTraffic } from './traffic.js';
import { checkRiskZones } from './risk.js';

// New Modules
import { initI18n, t, formatDistance } from './i18n.js';
import { fetchWeatherForRoute, updateWeatherUI, fetchInitialWeather, updateRouteWeatherForecast } from './weather.js';
import { calculateNightDrivingRisk, updateNightDrivingUI } from './night-driving.js';
import { initSafetyService, checkSafetyPoints, toggleSafetyVisibility } from './safety.js';
import { initAssistant, setAssistantData } from './assistant.js';
import { updateAnalytics, exportTrip } from './analytics.js';

// Auth Module
import { authState, login, register, logout, isAuthenticated, sendVerificationCode, verifyOTP, requestPasswordReset, resetPassword } from './auth.js';

// URL state
import { selectRouteIndex } from './route.js';

/**
 * APPLICATION CORE
 */

let activeTab = 'plan';
let stopsCount = 0;
let currentTripDetail = null;
let selectedEmoji = '😊';
let currentVehicleMode = localStorage.getItem('road_wizard_vehicle_mode') || 'car';

// Navigation State
let navMapInitialized = false;
let navRenderer = null;
let userWatchId = null;
let lastKnownPos = null;
let navAutoRecenter = true;

const loadGoogleMaps = () => {
    // Fallback to the key found in APK assets if Env var is missing
    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "AIzaSyDFFhUStwhl6FRcUv1JktNLPOgCl7oSO54";
    console.log("🔍 Checking API Key...", apiKey ? "Present" : "Missing");
    
    if (!apiKey || apiKey === 'YOUR_API_KEY') {
        console.error("❌ API Key Missing or Invalid!");
        showNotification("⚠️ API Key Missing! Check .env", "error");
        return;
    }


    console.log("📡 Injecting Google Maps script...");

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initApp&libraries=places,geometry&v=weekly`;
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
};

window.initApp = async () => {
    // 0. Update Simulated Time
    const updateSimTime = () => {
        const now = new Date();
        const timeStr = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
        const simTimeEl = document.getElementById('sim-time');
        if (simTimeEl) simTimeEl.innerText = timeStr;
    };
    updateSimTime();
    setInterval(updateSimTime, 10000);

    console.log("🚀 Starting RoadWizard Pro Initialization...");
    try {
        // 1. Initialize Map FIRST (Highest Priority)
        const map = initMap();
        console.log("✅ Map Object Created");
        
        initPlacesService(map);
        initRouteServices();
        
        // 2. Initialize secondary services
        initI18n();
        initAssistant();
        setupAutocompleteForBasicInputs();
        initSafetyService();

        // 3. Update Auth UI
        updateAuthUI();

        // 4. Load Async Data (Wrapped so they don't block)
        try {
            fetchInitialWeather();
            
            const history = await getHistory();
            updateAnalytics(history);
            await renderHistory();
            
            const last = loadLastTrip();
            if (last) restoreLastTrip(last);
        } catch (dataErr) {
            console.warn("⚠️ Data Sync Warning:", dataErr.message);
        }
        
        // 5. Map Listeners
        getDirectionsRenderer().addListener('directions_changed', () => {
            const result = getDirectionsRenderer().getDirections();
            if (result && result.routes[0]) {
                handleManualRouteUpdate(result.routes[0]);
                // Sync to navigation renderer if it exists
                if (navRenderer) {
                    navRenderer.setDirections(result);
                    updateNavHUD(result.routes[0]);
                }
            }
        });

        map.addListener('click', (e) => {
            handleMapClick(e.latLng);
        });

        handleSharedUrl();
        setupNetworkListeners();
        
        console.log("✨ RoadWizard Pro Fully Initialized");
    } catch (coreErr) {
        console.error("❌ CRITICAL INIT ERROR:", coreErr);
        showNotification("Critical Error: Map failed to load. Check API Key.", "error");
    }
};

const updateAuthUI = () => {
    const loggedOutSidebar = document.getElementById('auth-logged-out');
    const loggedInSidebar = document.getElementById('auth-logged-in');
    const loggedOutSettings = document.getElementById('settings-auth-logged-out');
    const loggedInSettings = document.getElementById('settings-auth-logged-in');
    
    const isAuth = isAuthenticated();

    if (isAuth) {
        if (loggedOutSidebar) loggedOutSidebar.classList.add('hidden');
        if (loggedInSidebar) {
            loggedInSidebar.classList.remove('hidden');
            document.getElementById('user-email').innerText = authState.user.email;
            document.getElementById('user-initials').innerText = authState.user.email[0].toUpperCase();
        }
        if (loggedOutSettings) loggedOutSettings.classList.add('hidden');
        if (loggedInSettings) loggedInSettings.classList.remove('hidden');
    } else {
        if (loggedOutSidebar) loggedOutSidebar.classList.remove('hidden');
        if (loggedInSidebar) loggedInSidebar.classList.add('hidden');
        if (loggedOutSettings) loggedOutSettings.classList.remove('hidden');
        if (loggedInSettings) loggedInSettings.classList.add('hidden');
    }
    
    // Refresh history when auth state changes
    renderHistory();
};

const handleSharedUrl = async () => {
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('share');
    
    if (sharedId) {
        showNotification("Loading shared journey...", "success");
        const sharedTrip = await getSharedTrip(sharedId);
        if (sharedTrip) {
            restoreSharedTrip(sharedTrip);
        } else {
            showNotification("Shared trip not found or expired.", "error");
        }
        return;
    }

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

const restoreSharedTrip = (trip) => {
    document.getElementById('start-input').value = trip.start;
    document.getElementById('dest-input').value = trip.end;
    if (trip.waypoints && trip.waypoints.length > 0) {
        trip.waypoints.forEach(w => {
            addStopInput();
            const inputs = document.querySelectorAll('#stops-container input');
            inputs[inputs.length - 1].value = w;
        });
    }
    handleRouteGeneration({ preventDefault: () => {} });
    showNotification(`Viewing journey: ${trip.name}`, "success");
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
    console.log("📅 DOMContentLoaded Event Fired");
    loadGoogleMaps();

    // Tab Switching
    document.querySelectorAll('[data-tab]').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Dark Mode Logic
    const themeToggle = document.getElementById('dark-mode-toggle');
    const themeIcon = document.getElementById('theme-icon');
    const themeStatus = document.getElementById('theme-status');

    const applyTheme = (isDark) => {
        if (isDark) {
            document.documentElement.classList.add('dark');
            if(themeStatus) themeStatus.innerText = 'Dark';
            if(themeToggle) themeToggle.checked = true;
        } else {
            document.documentElement.classList.remove('dark');
            if(themeStatus) themeStatus.innerText = 'Light';
            if(themeToggle) themeToggle.checked = false;
        }
        localStorage.setItem('road_wizard_theme', isDark ? 'dark' : 'light');
        setDarkMode(isDark);
    };

    // Load saved theme
    const savedTheme = localStorage.getItem('road_wizard_theme');
    applyTheme(savedTheme === 'dark');

    themeToggle?.addEventListener('change', () => {
        applyTheme(themeToggle.checked);
        showNotification(`${themeToggle.checked ? 'Night' : 'Day'} mode activated`, "success");
    });

    // Auth Listeners
    document.getElementById('sign-in-btn')?.addEventListener('click', () => {
        document.getElementById('auth-modal').classList.remove('hidden');
    });

    document.getElementById('close-auth-btn')?.addEventListener('click', () => {
        document.getElementById('auth-modal').classList.add('hidden');
    });

    document.getElementById('sign-out-btn')?.addEventListener('click', logout);

    let isRegistering = false;
    let authStep = 'main'; // 'main', 'otp', 'forgot'
    
    const updateAuthFormUI = () => {
        const title = document.getElementById('auth-title');
        const submitBtn = document.getElementById('auth-submit-btn');
        const toggleBtn = document.getElementById('auth-toggle-btn');
        const backBtn = document.getElementById('auth-back-btn');
        const passwordGroup = document.getElementById('auth-password-group');
        const otpGroup = document.getElementById('auth-otp-group');
        const forgotBtn = document.getElementById('forgot-password-btn');

        // Reset visibility
        passwordGroup.classList.remove('hidden');
        otpGroup.classList.add('hidden');
        backBtn.classList.add('hidden');
        toggleBtn.classList.remove('hidden');
        forgotBtn.classList.add('hidden');

        if (authStep === 'otp') {
            title.innerText = 'Verify Email';
            submitBtn.innerText = 'VERIFY & CONTINUE';
            passwordGroup.classList.add('hidden');
            otpGroup.classList.remove('hidden');
            toggleBtn.classList.add('hidden');
            backBtn.classList.remove('hidden');
        } else if (authStep === 'forgot') {
            title.innerText = 'Reset Password';
            submitBtn.innerText = 'SEND RESET LINK';
            passwordGroup.classList.add('hidden');
            toggleBtn.classList.add('hidden');
            backBtn.classList.remove('hidden');
        } else {
            // Main state (Logic/Signup)
            title.innerText = isRegistering ? 'Create Account' : 'Welcome Back';
            submitBtn.innerText = isRegistering ? 'SIGN UP' : 'CONTINUE';
            toggleBtn.innerHTML = isRegistering ? 'Already have an account? <span class="text-blue-600">Sign In</span>' : "Don't have an account? <span class=\"text-blue-600\">Sign Up</span>";
            if (!isRegistering) forgotBtn.classList.remove('hidden');
        }
    };

    document.getElementById('auth-toggle-btn')?.addEventListener('click', () => {
        isRegistering = !isRegistering;
        authStep = 'main';
        updateAuthFormUI();
    });

    document.getElementById('forgot-password-btn')?.addEventListener('click', () => {
        authStep = 'forgot';
        updateAuthFormUI();
    });

    document.getElementById('auth-back-btn')?.addEventListener('click', () => {
        authStep = 'main';
        updateAuthFormUI();
    });

    document.getElementById('resend-otp-btn')?.addEventListener('click', async () => {
        const email = document.getElementById('auth-email').value;
        if (!email) return showNotification("Enter email first", "warning");
        const res = await sendVerificationCode(email);
        if (res.success) showNotification("Magic code resent!", "success");
    });

    document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('auth-email').value;
        const password = document.getElementById('auth-password').value;
        const otp = document.getElementById('auth-otp').value;
        
        if (authStep === 'otp') {
            const result = await verifyOTP(email, otp);
            if (result.success) {
                document.getElementById('auth-modal').classList.add('hidden');
                showNotification(`Success! Account verified and logged in.`, "success");
                updateAuthUI();
                await renderHistory();
            } else {
                showNotification(result.message || "Invalid code or expired.", "error");
            }
        } else if (authStep === 'forgot') {
            const result = await requestPasswordReset(email);
            showNotification(result.message, result.success ? "success" : "error");
            if (result.success) {
                authStep = 'main';
                updateAuthFormUI();
            }
        } else {
            // Main Flow (Login or Initial Register)
            if (isRegistering) {
                // Send OTP first
                const otpRes = await sendVerificationCode(email);
                if (otpRes.success) {
                    showNotification("Verification code sent to email!", "success");
                    authStep = 'otp';
                    updateAuthFormUI();
                } else {
                    showNotification(otpRes.message, "error");
                }
            } else {
                // Regular Login
                const result = await login(email, password);
                if (result.success) {
                    document.getElementById('auth-modal').classList.add('hidden');
                    showNotification(`Welcome back, traveler!`, "success");
                    updateAuthUI();
                    await renderHistory();
                } else {
                    showNotification(result.message, "error");
                }
            }
        }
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

    // Modal Details Listeners
    document.getElementById('close-detail-btn')?.addEventListener('click', () => {
        document.getElementById('trip-detail-modal').classList.add('hidden');
    });

    // Review Logic
    document.querySelectorAll('.emoji-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            selectedEmoji = btn.dataset.emoji;
            document.querySelectorAll('.emoji-btn').forEach(b => b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50'));
            btn.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50');
        });
    });

    document.getElementById('review-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentTripDetail) return;

        const text = document.getElementById('review-text').value;
        const review = {
            emoji: selectedEmoji,
            text: text,
            date: new Date(),
            rating: 5 // Default
        };

        const updated = await updateTrip(currentTripDetail._id, { review });
        if (updated) {
            currentTripDetail = updated;
            showReviewDisplay(updated.review);
            showNotification("Review saved!", "success");
            await renderHistory();
        }
    });

    document.getElementById('edit-review-btn')?.addEventListener('click', () => {
        document.getElementById('review-display').classList.add('hidden');
        document.getElementById('review-form').classList.remove('hidden');
    });

    // Sharing Logic
    document.getElementById('share-link-btn')?.addEventListener('click', () => {
        if (!currentTripDetail) return;
        updateTrip(currentTripDetail._id, { isPublic: true }).then(() => {
            const url = `${window.location.origin}${window.location.pathname}?share=${currentTripDetail._id}`;
            navigator.clipboard.writeText(url);
            showNotification("Share link copied to clipboard!", "success");
        });
    });

    document.getElementById('share-whatsapp-btn')?.addEventListener('click', () => {
        if (!currentTripDetail) return;
        updateTrip(currentTripDetail._id, { isPublic: true }).then(() => {
            const url = `${window.location.origin}${window.location.pathname}?share=${currentTripDetail._id}`;
            window.open(`https://wa.me/?text=${encodeURIComponent("Check out my road trip plan on RoadWizard Pro! " + url)}`);
        });
    });

    document.getElementById('delete-trip-btn')?.addEventListener('click', async () => {
        if (!currentTripDetail) return;
        if (confirm("Permanently delete this trip?")) {
            await deleteTrip(currentTripDetail._id);
            document.getElementById('trip-detail-modal').classList.add('hidden');
            showNotification("Trip deleted.", "success");
            await renderHistory();
        }
    });

    // Timing Configuration
    const timeInput = document.getElementById('departure-time');
    const resetTimeBtn = document.getElementById('reset-time-btn');
    
    if (timeInput) {
        const updateNow = () => {
            const now = new Date();
            now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
            timeInput.value = now.toISOString().slice(0, 16);
        };
        updateNow();
        resetTimeBtn?.addEventListener('click', updateNow);
    }

    // Traffic Toggle
    document.getElementById('traffic-toggle')?.addEventListener('change', (e) => {
        toggleTraffic(getMap(), e.target.checked);
        const trafficStatus = document.getElementById('traffic-status');
        if (trafficStatus) trafficStatus.innerText = e.target.checked ? "On" : "Live";
    });

    // High Contrast
    document.getElementById('hc-toggle')?.addEventListener('click', () => {
        const isHC = document.body.classList.toggle('high-contrast');
        setHighContrast(isHC);
    });

    // Safety Awareness Toggle
    document.getElementById('safety-toggle')?.addEventListener('change', (e) => {
        toggleSafetyVisibility(e.target.checked);
        const results = getDirectionsRenderer().getDirections();
        if (results && results.routes[0]) {
            const detectedPoints = checkSafetyPoints(getMap(), results.routes[0]);
            updateSafetyUI(detectedPoints);
        }
    });

    // Actions
    document.getElementById('clear-history-btn')?.addEventListener('click', async () => {
        if (confirm("Clear all trip history?")) {
            await clearHistory();
            await renderHistory();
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



    // --- Navigation Mode Handlers ---
    document.getElementById('map')?.addEventListener('click', openNavigationMode);
    document.getElementById('distance-card')?.addEventListener('click', openNavigationMode);
    document.getElementById('current-loc-btn')?.addEventListener('click', () => {
        if ("geolocation" in navigator) {
            showNotification("🔍 Locating you...", "info");
            navigator.geolocation.getCurrentPosition((pos) => {
                const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                const geocoder = new google.maps.Geocoder();
                geocoder.geocode({ location: coords }, (results, status) => {
                    if (status === "OK" && results[0]) {
                        document.getElementById('start-input').value = results[0].formatted_address;
                        showNotification("📍 Current location found!", "success");
                    } else {
                        document.getElementById('start-input').value = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
                        showNotification("✅ GPS position set.", "success");
                    }
                });
            }, (err) => {
                showNotification("❌ GPS Error: Please enable location services.", "error");
            }, { enableHighAccuracy: true });
        } else {
            showNotification("Device does not support GPS.", "error");
        }
    });

    document.getElementById('close-nav-btn')?.addEventListener('click', stopNavigation);
    document.getElementById('recenter-btn')?.addEventListener('click', () => {
        navAutoRecenter = true;
        if (lastKnownPos) recenterNavMap(lastKnownPos);
    });

    // Vehicle Mode Toggle
    const carBtn = document.getElementById('mode-car');
    const bikeBtn = document.getElementById('mode-bike');
    let recalcTimeout;

    const setVehicleMode = (mode, shouldRecalc = true) => {
        currentVehicleMode = mode;
        localStorage.setItem('road_wizard_vehicle_mode', mode);

        // Update UI
        if (mode === 'car') {
            carBtn?.classList.add('bg-white', 'shadow-sm', 'text-blue-600', 'border', 'border-slate-200');
            carBtn?.classList.remove('text-slate-500');
            bikeBtn?.classList.remove('bg-white', 'shadow-sm', 'text-blue-600', 'border', 'border-slate-200');
            bikeBtn?.classList.add('text-slate-500');
        } else {
            bikeBtn?.classList.add('bg-white', 'shadow-sm', 'text-blue-600', 'border', 'border-slate-200');
            bikeBtn?.classList.remove('text-slate-500');
            carBtn?.classList.remove('bg-white', 'shadow-sm', 'text-blue-600', 'border', 'border-slate-200');
            carBtn?.classList.add('text-slate-500');
        }

        if (shouldRecalc) {
            clearTimeout(recalcTimeout);
            recalcTimeout = setTimeout(() => {
                const start = document.getElementById('start-input').value;
                const end = document.getElementById('dest-input').value;
                if (start && end) {
                    handleRouteGeneration({ preventDefault: () => { } });
                }
            }, 400); // 400ms debounce
        }
    };

    carBtn?.addEventListener('click', () => setVehicleMode('car'));
    bikeBtn?.addEventListener('click', () => setVehicleMode('bike'));

    // Initial state set silently
    setVehicleMode(currentVehicleMode, false);

    // --- Mobile Map View Toggle ---
    const viewToggleBtn = document.getElementById('view-toggle');
    const sidebar = document.getElementById('sidebar');
    let isMapMode = false;

    if (viewToggleBtn && sidebar) {
        viewToggleBtn.addEventListener('click', () => {
            isMapMode = !isMapMode;
            
            if (isMapMode) {
                // Show Map Mode
                sidebar.classList.add('hidden');
                viewToggleBtn.innerHTML = `
                    <span class="text-lg">📝</span>
                    <span class="text-xs font-bold text-blue-600 uppercase tracking-wider">Show Panel</span>
                `;
            } else {
                // Show Panel Mode
                sidebar.classList.remove('hidden');
                viewToggleBtn.innerHTML = `
                    <span class="text-lg">🗺️</span>
                    <span class="text-xs font-bold text-blue-600 uppercase tracking-wider">Show Map</span>
                `;
            }

            // Trigger Map Resize
            const map = getMap();
            if (map) {
                setTimeout(() => google.maps.event.trigger(map, "resize"), 100);
            }
        });
    }

    // --- AI Assistant FAB ---
    document.getElementById('ai-assistant-btn')?.addEventListener('click', () => {
        showNotification("🤖 AI Assistant Active. How can I help?", "success");
        // Future: Open Assistant Modal
    });

});


/**
 * CORE FUNCTIONALITY
 */

const switchTab = (tabId) => {
    activeTab = tabId;
    // Hide all sections starting with tab-
    document.querySelectorAll('section[id^="tab-"]').forEach(s => s.classList.add('hidden'));
    
    // Show the target section
    const targetSection = document.getElementById(`tab-${tabId}`);
    if (targetSection) targetSection.classList.remove('hidden');
    
    // Update all tab buttons (both sidebar header and bottom nav)
    document.querySelectorAll('[data-tab]').forEach(b => {
        const isActive = b.dataset.tab === tabId;
        b.classList.toggle('active', isActive);
        if (isActive) {
            b.setAttribute('aria-selected', 'true');
        } else {
            b.removeAttribute('aria-selected');
        }
    });
};

const addStopInput = () => {
    if (stopsCount >= 10) return showNotification("Maximum 10 stops reached.", "warning");
    
    stopsCount++;
    const container = document.getElementById('stops-container');
    const id = `stop-${stopsCount}`;
    
    const stopDiv = document.createElement('div');
    stopDiv.id = `container-${id}`;
    stopDiv.className = 'relative animate-slide-up';
    stopDiv.innerHTML = `
        <div class="absolute left-[-26px] top-1/2 -translate-y-1/2 w-4 h-[2px] bg-slate-800"></div>
        <div class="relative group">
            <span class="input-icon text-slate-500 text-xs">○</span>
            <input type="text" id="${id}" placeholder="Next Stop" 
                class="premium-input w-full">
            <button type="button" onclick="removeStop('${id}')" 
                class="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-500 hover:text-red-500 transition-colors">✕</button>
        </div>
    `;
    
    container.appendChild(stopDiv);
    setupAutocomplete(id);
};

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

// Global for remove button
window.removeStop = (id) => {
    const el = document.getElementById(`container-${id}`);
    if (el) {
        el.remove();
        stopsCount--;
        // Recalculate route if possible
        const start = document.getElementById('start-input').value;
        const end = document.getElementById('dest-input').value;
        if (start && end) {
            handleRouteGeneration({ preventDefault: () => { } });
        }
    }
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
        const vehicleMode = currentVehicleMode;

        // Collect waypoints
        const waypoints = [];
        document.querySelectorAll('#stops-container input').forEach(inp => {
            if (inp.value) waypoints.push(inp.value);
        });

        // Determine options based on optimization choice
        let routeOptions = { 
            optimizeWaypoints: true,
            vehicleMode: vehicleMode 
        };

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

        // Update Results UI - with null checks
        const resultsEl = document.getElementById('results');
        const vehicleIconEl = document.getElementById('vehicle-icon-display');
        const distanceEl = document.getElementById('distance-display');
        const durationEl = document.getElementById('duration-display');
        
        if (resultsEl) resultsEl.classList.remove('opacity-0');
        if (vehicleIconEl) vehicleIconEl.innerText = vehicleMode === 'car' ? '🚗' : '🏍️';
        if (distanceEl) distanceEl.innerText = stats.distanceText;
        if (durationEl) durationEl.innerText = stats.durationText;

        // Fuel - with null checks
        const fuelAvgEl = document.getElementById('fuel-avg');
        const fuelPriceEl = document.getElementById('fuel-price');
        const fuelAvg = fuelAvgEl ? (parseFloat(fuelAvgEl.value) || 12) : 12;
        const fuelPrice = fuelPriceEl ? (parseFloat(fuelPriceEl.value) || 280) : 280;
        const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, end);
        
        if (fuelResult) {
            const fuelCostEl = document.getElementById('fuel-cost-display');
            const fuelLitersEl = document.getElementById('fuel-liters-display');
            const fuelSummaryEl = document.getElementById('fuel-summary');
            
            if (fuelCostEl) fuelCostEl.innerText = `Rs. ${fuelResult.totalCost}`;
            if (fuelLitersEl) fuelLitersEl.innerText = `${fuelResult.fuelUsed} L`;
            if (fuelSummaryEl) fuelSummaryEl.classList.remove('hidden');
        }


        // Accident-Prone Zone Detection
        const detectedRisks = checkRiskZones(getMap(), route);
        updateRiskUI(detectedRisks);

        // Safety Awareness Detection (Speed Cameras & Police)
        const safetyPoints = checkSafetyPoints(getMap(), route);
        updateSafetyUI(safetyPoints);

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

        // Night Driving Risk
        const departureTimeVal = document.getElementById('departure-time').value;
        const departureDate = departureTimeVal ? new Date(departureTimeVal) : new Date();
        
        const nightRisk = await calculateNightDrivingRisk(route, departureDate);
        updateNightDrivingUI(nightRisk);

        // Update Analytics Preview
        updateAnalytics(await getHistory(), {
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

        // Update main displays - with null checks
        const stats = calculateRouteStats(response.routes[index]);
        const distEl = document.getElementById('distance-display');
        const durEl = document.getElementById('duration-display');
        if (distEl) distEl.innerText = stats.distanceText;
        if (durEl) durEl.innerText = stats.durationText;

        // Re-calculate fuel - with null checks
        const fuelAvgEl = document.getElementById('fuel-avg');
        const fuelPriceEl = document.getElementById('fuel-price');
        const fuelAvg = fuelAvgEl ? (parseFloat(fuelAvgEl.value) || 12) : 12;
        const fuelPrice = fuelPriceEl ? (parseFloat(fuelPriceEl.value) || 280) : 280;
        const destInput = document.getElementById('dest-input');
        const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, destInput ? destInput.value : '');
        if (fuelResult) {
            const fuelCostEl = document.getElementById('fuel-cost-display');
            const fuelLitersEl = document.getElementById('fuel-liters-display');
            if (fuelCostEl) fuelCostEl.innerText = `Rs. ${fuelResult.totalCost}`;
            if (fuelLitersEl) fuelLitersEl.innerText = `${fuelResult.fuelUsed} L`;
        }


        // Update Weather for different route
        fetchWeatherForRoute(response.routes[index].overview_path).then(w => {
            updateWeatherUI(w);
            updateRouteWeatherForecast(w, {
                startAddress: document.getElementById('start-input').value,
                endAddress: document.getElementById('dest-input').value
            });
        });

        // Night Driving Risk for different route
        const departureTimeVal = document.getElementById('departure-time').value;
        const departureDate = departureTimeVal ? new Date(departureTimeVal) : new Date();
        
        calculateNightDrivingRisk(response.routes[index], departureDate).then(risk => {
            updateNightDrivingUI(risk);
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

        // Update Safety Points for different route
        const safetyPoints = checkSafetyPoints(getMap(), response.routes[index]);
        updateSafetyUI(safetyPoints);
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

const renderHistory = async () => {
    const list = document.getElementById('saved-trips-list');
    const history = await getHistory();
    
    // Update dashboard while we have the data
    updateAnalytics(history);

    if (history.length === 0) {
        list.innerHTML = `<div class="text-center py-12 text-slate-400 text-xs text-balance">
            ${isAuthenticated() ? "No stored journeys yet. Your adventures will appear here." : "Sign in to save and access your journeys across devices."}
        </div>`;
        return;
    }

    list.innerHTML = history.map(trip => {
        const id = trip._id || trip.id;
        return `
            <div class="p-4 bg-white rounded-2xl border border-slate-100 hover:border-blue-200 transition-all group cursor-pointer shadow-sm mb-3" onclick="window.showTripDetails('${id}')">
                <div class="flex items-center justify-between mb-2">
                    <span class="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">${trip.distance}</span>
                    <div class="flex items-center gap-2">
                        ${trip.review ? `<span class="text-xs">${trip.review.emoji}</span>` : ''}
                        <span class="text-[8px] text-slate-400 font-bold uppercase">${new Date(trip.date).toLocaleDateString()}</span>
                    </div>
                </div>
                <div class="text-xs font-bold text-slate-700 mb-1 group-hover:text-blue-700 transition-colors uppercase truncate">→ ${trip.end}</div>
                <div class="text-[10px] text-slate-400 font-medium truncate">${trip.start}</div>
            </div>
        `;
    }).join('');
};

window.showTripDetails = async (id) => {
    const history = await getHistory();
    const trip = history.find(t => (t._id === id || t.id === id));
    if (!trip) return;

    currentTripDetail = trip;
    
    // Get elements with null checks
    const tripNameEl = document.getElementById('detail-trip-name');
    const tripDateEl = document.getElementById('detail-trip-date');
    const distEl = document.getElementById('detail-dist');
    const durEl = document.getElementById('detail-dur');
    const fuelEl = document.getElementById('detail-fuel');
    const itineraryEl = document.getElementById('detail-itinerary');
    const reviewDisplay = document.getElementById('review-display');
    const reviewForm = document.getElementById('review-form');
    const reviewText = document.getElementById('review-text');
    const tripDetailModal = document.getElementById('trip-detail-modal');
    
    if (tripNameEl) tripNameEl.innerText = `Expedition to ${trip.end}`;
    if (tripDateEl) tripDateEl.innerText = new Date(trip.date).toDateString();
    if (distEl) distEl.innerText = trip.distance;
    if (durEl) durEl.innerText = trip.duration;
    if (fuelEl) fuelEl.innerText = trip.fuelCost;
    
    // Itinerary
    const itinerary = [trip.start, ...(trip.waypoints || []), trip.end];
    if (itineraryEl) {
        itineraryEl.innerHTML = itinerary.map((loc, i) => `
            <div class="flex items-center gap-3">
                <div class="w-2 h-2 rounded-full ${i === 0 ? 'bg-blue-500' : (i === itinerary.length - 1 ? 'bg-red-500' : 'bg-slate-300')}"></div>
                <span class="text-xs font-medium text-slate-700">${loc || 'Unknown Point'}</span>
            </div>
        `).join('');
    }

    // Review logic
    if (trip.review) {
        showReviewDisplay(trip.review);
    } else {
        if (reviewDisplay) reviewDisplay.classList.add('hidden');
        if (reviewForm) reviewForm.classList.remove('hidden');
        if (reviewText) reviewText.value = '';

        selectedEmoji = '😊';
        document.querySelectorAll('.emoji-btn').forEach(b => b.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50'));
    }

    document.getElementById('trip-detail-modal').classList.remove('hidden');
};

const showReviewDisplay = (review) => {
    const reviewForm = document.getElementById('review-form');
    const reviewDisplay = document.getElementById('review-display');
    const displayEmoji = document.getElementById('display-emoji');
    const displayText = document.getElementById('display-text');
    
    if (reviewForm) reviewForm.classList.add('hidden');
    if (reviewDisplay) reviewDisplay.classList.remove('hidden');
    if (displayEmoji) displayEmoji.innerText = review.emoji || '😊';
    if (displayText) displayText.innerText = review.text || 'No comments provided.';
};

const saveCurrentTrip = async () => {
    if (!isAuthenticated()) {
        showNotification("Please sign in to save trips permanently!", "warning");
        const authModal = document.getElementById('auth-modal');
        if (authModal) authModal.classList.remove('hidden');
        return;
    }

    const startEl = document.getElementById('start-input');
    const destEl = document.getElementById('dest-input');
    const distEl = document.getElementById('distance-display');
    const durEl = document.getElementById('duration-display');
    const fuelCostEl = document.getElementById('fuel-cost-display');
    
    const start = startEl ? startEl.value : '';
    const end = destEl ? destEl.value : '';
    const dist = distEl ? distEl.innerText : '--';
    
    if (dist === '--') return showNotification("Calculate a route first!", "warning");

    const waypoints = Array.from(document.querySelectorAll('#stops-container input')).map(i => i.value).filter(v => !!v);

    const trip = {
        start,
        end,
        distance: dist,
        duration: durEl ? durEl.innerText : '--',
        fuelCost: fuelCostEl ? fuelCostEl.innerText : '--',
        waypoints,
        date: new Date()
    };


    showNotification("Synchronizing with cloud...", "success");

    const result = await saveTrip(trip);
    if (result.success) {
        showNotification("Journey saved successfully!", "success");
        await renderHistory();
        switchTab('saved');
    } else {
        showNotification(result.message || "Cloud sync failed.", "error");
    }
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
window.restoreTrip = async (id) => {
    const history = await getHistory();
    const trip = history.find(t => (t._id === id || t.id === id));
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

const handleManualRouteUpdate = async (route) => {
    const stats = calculateRouteStats(route);
    const destEl = document.getElementById('dest-input');
    const end = destEl ? destEl.value : '';

    // Update Results UI - with null checks
    const resultsEl = document.getElementById('results');
    const distEl = document.getElementById('distance-display');
    const durEl = document.getElementById('duration-display');
    
    if (resultsEl) resultsEl.classList.remove('opacity-0');
    if (distEl) distEl.innerText = stats.distanceText;
    if (durEl) durEl.innerText = stats.durationText;

    // Fuel Re-calculation - with null checks
    const fuelAvgEl = document.getElementById('fuel-avg');
    const fuelPriceEl = document.getElementById('fuel-price');
    const fuelAvg = fuelAvgEl ? (parseFloat(fuelAvgEl.value) || 12) : 12;
    const fuelPrice = fuelPriceEl ? (parseFloat(fuelPriceEl.value) || 280) : 280;
    const fuelResult = calculateFuel(stats.distanceText, fuelAvg, fuelPrice, end);
    
    if (fuelResult) {
        const fuelCostEl = document.getElementById('fuel-cost-display');
        const fuelLitersEl = document.getElementById('fuel-liters-display');
        const fuelSummaryEl = document.getElementById('fuel-summary');
        
        if (fuelCostEl) fuelCostEl.innerText = `Rs. ${fuelResult.totalCost}`;
        if (fuelLitersEl) fuelLitersEl.innerText = `${fuelResult.fuelUsed} L`;
        if (fuelSummaryEl) fuelSummaryEl.classList.remove('hidden');
    }


    // Weather Update for new path
    fetchWeatherForRoute(route.overview_path).then(w => {
        updateWeatherUI(w);
        updateRouteWeatherForecast(w, {
            startAddress: document.getElementById('start-input').value,
            endAddress: document.getElementById('dest-input').value
        });
    });

    // Night Driving Risk Update for manual change
    const departureTimeVal = document.getElementById('departure-time').value;
    const departureDate = departureTimeVal ? new Date(departureTimeVal) : new Date();
    
    calculateNightDrivingRisk(route, departureDate).then(risk => {
        updateNightDrivingUI(risk);
    });

    // Risk Check for new path
    const detectedRisks = checkRiskZones(getMap(), route);
    updateRiskUI(detectedRisks);

    // Safety Check for new path
    const safetyPoints = checkSafetyPoints(getMap(), route);
    updateSafetyUI(safetyPoints);

    // AI Assistant Update
    setAssistantData({
        end: document.getElementById('dest-input').value,
        distance: stats.distanceText,
        duration: stats.durationText,
        risks: detectedRisks
    });

    // Analytics Update
    updateAnalytics(await getHistory(), {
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

const updateSafetyUI = (points) => {
    const container = document.getElementById('safety-alerts');
    const list = document.getElementById('safety-alerts-list');

    if (!points || points.length === 0) {
        container.classList.add('hidden');
        return;
    }

    container.classList.remove('hidden');
    list.innerHTML = points.map(p => {
        const isCamera = p.type === 'speed_camera';
        const distanceText = p.distance.toFixed(1) + " km";
        return `
            <li class="flex items-start justify-between gap-2 p-2 bg-white/50 rounded-xl border border-blue-100/50">
                <div class="flex items-start gap-2">
                    <span class="text-sm">${isCamera ? '📸' : '👮'}</span>
                    <div>
                        <div class="text-[10px] font-bold text-slate-800">${p.description}</div>
                        <div class="text-[8px] text-slate-400 capitalize">${p.type.replace('_', ' ')} ahead</div>
                    </div>
                </div>
                <div class="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full self-center">
                    ${distanceText}
                </div>
            </li>
        `;
    }).join('');

    // Highlight the container briefly
    container.classList.add('ring-2', 'ring-blue-400', 'ring-opacity-50');
    setTimeout(() => container.classList.remove('ring-2', 'ring-blue-400', 'ring-opacity-50'), 2000);
};

const handleMapClick = (latLng) => {
    // This is now disabled or transformed because we want clicking the map to open navigation
    // However, we can keep it for right-click or long-press if needed.
    // For now, let's just keep the logic but the event listener moved to navigation.
};

const openNavigationMode = () => {
    const modal = document.getElementById('full-map-modal');
    modal.classList.remove('hidden');
    
    if (!navMapInitialized) {
        initNavMap();
        navRenderer = new google.maps.DirectionsRenderer({
            map: getNavMap(),
            suppressMarkers: false,
            polylineOptions: {
                strokeColor: '#1a73e8', // Google Blue
                strokeWeight: 12,
                strokeOpacity: 0.95
            }
        });
        navMapInitialized = true;
        
        // Listen for user panning to disable auto-recenter
        getNavMap().addListener('dragstart', () => {
            navAutoRecenter = false;
        });
    }

    // Sync Route
    const mainResult = getDirectionsRenderer().getDirections();
    if (mainResult) {
        // Redraw route on navigation map
        navRenderer.setMap(null);
        navRenderer.setMap(getNavMap());
        navRenderer.setDirections(mainResult);
        
        // Fix for route not showing: ensure it renders after a tiny delay
        setTimeout(() => {
            navRenderer.setDirections(mainResult);
            if (mainResult.routes[0]) updateNavHUD(mainResult.routes[0]);
        }, 100);
    }

    // Start Tracking
    if ("geolocation" in navigator) {
        userWatchId = navigator.geolocation.watchPosition((pos) => {
            const coords = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude
            };
            lastKnownPos = coords;
            
            // Update Speed (m/s to km/h)
            const speed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;
            document.getElementById('nav-speed').innerText = speed;
            
            // Update User Movement
            updateUserMarker(coords, pos.coords.heading || 0);

            if (navAutoRecenter) {
                updateNavCamera(coords, pos.coords.heading || 0);
            }

            // Sync ETA and Instructions
            if (mainResult && mainResult.routes[0]) {
                updateNavHUD(mainResult.routes[0], coords);
            }
        }, (err) => {
            console.error("GPS Error:", err);
            showNotification("GPS Signal Lost", "error");
        }, {
            enableHighAccuracy: true,
            maximumAge: 1000,
            timeout: 5000
        });
    } else {
        showNotification("Geolocation not supported", "error");
    }
};

const stopNavigation = () => {
    document.getElementById('full-map-modal').classList.add('hidden');
    if (userWatchId !== null) {
        navigator.geolocation.clearWatch(userWatchId);
        userWatchId = null;
    }
};

const updateNavHUD = (route, userPos = null) => {
    if (!route) return;

    const legs = route.legs;
    const totalDistMeters = legs.reduce((acc, leg) => acc + leg.distance.value, 0);
    const totalDurSeconds = legs.reduce((acc, leg) => acc + leg.duration.value, 0);

    // Update ETA and Total Distance
    if (document.getElementById('nav-eta')) {
        document.getElementById('nav-eta').innerText = Math.round(totalDurSeconds / 60) + " min";
    }
    if (document.getElementById('nav-dist')) {
        document.getElementById('nav-dist').innerText = (totalDistMeters / 1000).toFixed(1) + " km";
    }

    // Update Instruction (Simplified)
    const currentStep = legs[0].steps[0];
    if (currentStep) {
        const navTextEl = document.getElementById('nav-instruction-text');
        const navDistEl = document.getElementById('nav-instruction-dist');
        if (navTextEl) navTextEl.innerHTML = currentStep.instructions;
        if (navDistEl) navDistEl.innerText = currentStep.distance.text + " to next turn";
    }


    if (!navAutoRecenter && !userPos) {
        getNavMap().setOptions({ zoom: 15 });
    }
};

