# 🚗 Real Road Trip Planner

A professional, production-ready road trip planning application.

## Tech Stack
- HTML5, Tailwind CSS, Vanilla JS
- Google Maps Platform (Maps, Places, Directions)
- LocalStorage for Trip Persistence

## Features
- 🗺️ Interactive Google Maps (Pakistan centered)
- 📍 Autocomplete for Start & Destination
- 🚗 Routing with Distance & Duration calculation
- 💾 **Auto-save:** Remembers your last trip
- ⚠️ **Smart Error Handling:** Friendly notifications for API errors

## Setup
1. Clone repository
2. **CRITICAL:** Create a `.env` file in the root directory and add: `VITE_GOOGLE_MAPS_API_KEY=YOUR_API_KEY`.
   - *Note:* Restrict your key by HTTP Referrer in Google Cloud Console to prevent theft.
3. Open `index.html` via a local server (e.g., Live Server)
