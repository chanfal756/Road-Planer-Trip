/**
 * Auth Service
 * Handles user authentication state and API calls.
 */

const API_BASE_URL = 'http://localhost:5000/api/auth';

export const authState = {
    user: JSON.parse(localStorage.getItem('road_wizard_user')),
    token: localStorage.getItem('road_wizard_token')
};

export const register = async (email, password) => {
    try {
        const response = await fetch(`${API_BASE_URL}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();
        if (response.ok) {
            saveAuth(data);
            return { success: true, user: data };
        }
        throw new Error(data.message);
    } catch (err) {
        return { success: false, message: err.message };
    }
};

export const login = async (email, password) => {
    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await response.json();
        if (response.ok) {
            saveAuth(data);
            return { success: true, user: data };
        }
        throw new Error(data.message);
    } catch (err) {
        return { success: false, message: err.message };
    }
};

export const logout = () => {
    localStorage.removeItem('road_wizard_user');
    localStorage.removeItem('road_wizard_token');
    authState.user = null;
    authState.token = null;
    window.location.reload();
};

const saveAuth = (data) => {
    localStorage.setItem('road_wizard_user', JSON.stringify({ email: data.email }));
    localStorage.setItem('road_wizard_token', data.token);
    authState.user = { email: data.email };
    authState.token = data.token;
};

export const isAuthenticated = () => !!authState.token;

export const getAuthHeader = () => {
    return authState.token ? { 'Authorization': authState.token } : {};
};
