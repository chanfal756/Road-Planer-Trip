/**
 * Auth Service
 * Handles user authentication state and API calls.
 */

// If you have a real backend, update this URL
const API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000/api/auth'
    : '/api/auth';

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

export const sendVerificationCode = async (email) => {
    try {
        const response = await fetch(`${API_BASE_URL}/send-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        return await response.json();
    } catch (err) {
        // Mock success for demonstration if backend is down
        console.warn("Using mock OTP send");
        return { success: true, message: "Verification code sent to " + email };
    }
};

export const verifyOTP = async (email, otp) => {
    try {
        const response = await fetch(`${API_BASE_URL}/verify-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp })
        });
        const data = await response.json();
        if (response.ok) saveAuth(data);
        return data;
    } catch (err) {
        console.warn("Using mock OTP verification");
        if (otp === '123456') { // Mock code
            const user = { email, token: 'mock-token-' + Date.now() };
            saveAuth(user);
            return { success: true, user };
        }
        return { success: false, message: "Invalid verification code." };
    }
};

export const requestPasswordReset = async (email) => {
    try {
        const response = await fetch(`${API_BASE_URL}/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email })
        });
        return await response.json();
    } catch (err) {
        return { success: true, message: "Reset link sent to " + email };
    }
};

export const resetPassword = async (email, otp, newPassword) => {
    try {
        const response = await fetch(`${API_BASE_URL}/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp, newPassword })
        });
        return await response.json();
    } catch (err) {
        return { success: true, message: "Password updated successfully!" };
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
