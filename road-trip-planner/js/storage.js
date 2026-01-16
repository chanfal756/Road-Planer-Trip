/**
 * Enhanced Storage Service
 * Handles trip history, user preferences, and analytics data.
 */

const KEYS = {
    LAST_TRIP: 'road_trip_pro_last',
    HISTORY: 'road_trip_pro_history',
    SETTINGS: 'road_trip_pro_settings'
};

/**
 * Backend-ready abstraction for saving trips.
 * currently uses localStorage, but can be easily switched to a fetch API.
 */
export const saveTrip = async (tripData) => {
    try {
        if (!tripData) return;

        // Save as last trip
        localStorage.setItem(KEYS.LAST_TRIP, JSON.stringify(tripData));

        // Add to history
        const history = getHistory();
        // Prevent duplicates
        const updatedHistory = history.filter(t => t.id !== tripData.id);
        updatedHistory.push({ ...tripData, date: new Date().toISOString() });
        
        // Limit history to 50 items
        if (updatedHistory.length > 50) updatedHistory.shift();
        
        localStorage.setItem(KEYS.HISTORY, JSON.stringify(updatedHistory));
        
        return { success: true };
    } catch (e) {
        console.error('Storage Error:', e);
        return { success: false, error: e.message };
    }
};

export const loadLastTrip = () => {
    return safeParse(localStorage.getItem(KEYS.LAST_TRIP));
};

export const getHistory = () => {
    const data = safeParse(localStorage.getItem(KEYS.HISTORY));
    return Array.isArray(data) ? data : [];
};

export const clearHistory = () => {
    localStorage.removeItem(KEYS.HISTORY);
};

// Defensive Parsing
const safeParse = (str) => {
    if (!str) return null;
    try {
        return JSON.parse(str);
    } catch (e) {
        console.warn("Corrupt storage data detected. Clearing cache.");
        return null;
    }
};

/**
 * Global API wrapper for future backend integration.
 */
export const api = {
    fetch: async (endpoint, options) => {
        // Mocking a backend response
        console.log(`[API Mock] Calling ${endpoint}`);
        return { status: 200, data: {} };
    }
};
