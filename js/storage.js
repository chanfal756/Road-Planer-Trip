import { getAuthHeader, isAuthenticated } from './auth.js';

const API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000/api'
    : '/api';

const KEYS = {
    LAST_TRIP: 'road_trip_pro_last',
    HISTORY: 'road_trip_pro_history',
    SETTINGS: 'road_trip_pro_settings'
};

/**
 * Saves a trip to MongoDB with local backup.
 */
export const saveTrip = async (tripData) => {
    try {
        if (!tripData) return;

        // 1. Save locally as "Last Trip" for instant recovery
        localStorage.setItem(KEYS.LAST_TRIP, JSON.stringify(tripData));

        if (!isAuthenticated()) {
            return { success: false, message: 'Please sign in to save trips permanently.' };
        }

        // 2. Try to sync with MongoDB
        const response = await fetch(`${API_BASE_URL}/trips`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(tripData)
        });

        if (!response.ok) {
            throw new Error('Sync failed, falling back to local storage.');
        }

        const savedTrip = await response.json();
        return { success: true, source: 'backend', trip: savedTrip };
    } catch (e) {
        console.warn('Backend unavailable, using Local Storage:', e);
        
        // Fallback: Save to local history
        const history = getLocalHistory();
        const updatedHistory = history.filter(t => t.id !== tripData.id);
        updatedHistory.push({ ...tripData, date: new Date().toISOString() });
        if (updatedHistory.length > 50) updatedHistory.shift();
        localStorage.setItem(KEYS.HISTORY, JSON.stringify(updatedHistory));
        
        return { success: true, source: 'local' };
    }
};

export const updateTrip = async (id, data) => {
    try {
        const response = await fetch(`${API_BASE_URL}/trips/${id}`, {
            method: 'PATCH',
            headers: { 
                'Content-Type': 'application/json',
                ...getAuthHeader()
            },
            body: JSON.stringify(data)
        });
        return await response.json();
    } catch (e) {
        console.error('Update failed:', e);
        return null;
    }
};

export const deleteTrip = async (id) => {
    try {
        const response = await fetch(`${API_BASE_URL}/trips/${id}`, {
            method: 'DELETE',
            headers: getAuthHeader()
        });
        return response.ok;
    } catch (e) {
        console.error('Delete failed:', e);
        return false;
    }
};

/**
 * Loads the single most recent trip from local cache.
 */
export const loadLastTrip = () => {
    return safeParse(localStorage.getItem(KEYS.LAST_TRIP));
};

/**
 * Fetches history from MongoDB, merging with local if necessary.
 */
export const getHistory = async () => {
    try {
        if (!isAuthenticated()) return getLocalHistory();

        const response = await fetch(`${API_BASE_URL}/trips`, {
            headers: getAuthHeader()
        });
        if (!response.ok) throw new Error('Network response not ok');
        
        const backendTrips = await response.json();
        return backendTrips.sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (e) {
        console.warn('Retrieving local history only:', e);
        return getLocalHistory();
    }
};

/**
 * Helper to get strictly local history.
 */
const getLocalHistory = () => {
    const data = safeParse(localStorage.getItem(KEYS.HISTORY));
    return Array.isArray(data) ? data : [];
};

/**
 * Clears both MongoDB and Local History.
 */
export const clearHistory = async () => {
    try {
        if (isAuthenticated()) {
            await fetch(`${API_BASE_URL}/trips`, { 
                method: 'DELETE',
                headers: getAuthHeader()
            });
        }
        localStorage.removeItem(KEYS.HISTORY);
        return { success: true };
    } catch (e) {
        console.error('Failed to clear backend history:', e);
        localStorage.removeItem(KEYS.HISTORY);
        return { success: false };
    }
};

export const getSharedTrip = async (id) => {
    try {
        const response = await fetch(`${API_BASE_URL}/trips/share/${id}`);
        if (!response.ok) return null;
        return await response.json();
    } catch (e) {
        return null;
    }
};

// Defensive Parsing
const safeParse = (str) => {
    if (!str) return null;
    try {
        return JSON.parse(str);
    } catch (e) {
        return null;
    }
};
