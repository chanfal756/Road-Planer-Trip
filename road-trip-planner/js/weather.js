/**
 * Weather Integration Service
 * Fetches conditions for start, midpoint, and destination points.
 */

const WEATHER_API_URL = 'https://api.openweathermap.org/data/2.5/weather';

export const fetchWeatherForRoute = async (points) => {
    const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY;
    
    if (!apiKey || apiKey === 'YOUR_WEATHER_KEY') {
        console.warn("OpenWeatherMap API Key missing. Using mock weather data.");
        return getMockWeather();
    }

    try {
        // We take start, middle, and end
        const samples = [points[0], points[Math.floor(points.length / 2)], points[points.length - 1]];
        const weatherData = await Promise.all(samples.map(point => fetchWeather(point, apiKey)));
        
        return {
            start: weatherData[0],
            mid: weatherData[1],
            end: weatherData[2],
            isMock: false
        };
    } catch (error) {
        console.error("Weather fetch failed:", error);
        return getMockWeather();
    }
};

const fetchWeather = async (point, key) => {
    const lat = typeof point.lat === 'function' ? point.lat() : point.lat;
    const lng = typeof point.lng === 'function' ? point.lng() : point.lng;
    const response = await fetch(`${WEATHER_API_URL}?lat=${lat}&lon=${lng}&appid=${key}&units=metric`);
    if (!response.ok) throw new Error("Weather API error");
    return response.json();
};

const getMockWeather = () => ({
    start: { main: { temp: 24, humidity: 65 }, weather: [{ main: 'Clear', icon: '01d' }], wind: { speed: 3.5 }, visibility: 10000 },
    mid: { main: { temp: 28, humidity: 70 }, weather: [{ main: 'Clouds', icon: '03d' }], wind: { speed: 4.2 }, visibility: 8000 },
    end: { main: { temp: 22, humidity: 60 }, weather: [{ main: 'Clear', icon: '01d' }], wind: { speed: 2.8 }, visibility: 10000 },
    isMock: true
});

export const fetchInitialWeather = async () => {
    const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY;
    const miniTemp = document.getElementById('temp-mini');
    const miniCond = document.getElementById('cond-mini');

    // Default point (Lahore)
    const defaultPoint = { lat: 31.5204, lng: 74.3587 };

    if (!apiKey || apiKey === 'YOUR_WEATHER_KEY') {
        const mock = getMockWeather();
        if (miniTemp) miniTemp.innerText = `${mock.start.main.temp}°C`;
        if (miniCond) miniCond.innerText = mock.start.weather[0].main;
        return;
    }

    try {
        const data = await fetchWeather(defaultPoint, apiKey);
        if (miniTemp) miniTemp.innerText = `${Math.round(data.main.temp)}°C`;
        if (miniCond) miniCond.innerText = data.weather[0].main;
    } catch (e) {
        console.warn("Initial weather fetch failed", e);
    }
};

export const updateWeatherUI = (data) => {
    const card = document.getElementById('weather-card');
    const container = document.getElementById('weather-summary');
    const miniTemp = document.getElementById('temp-mini');
    const miniCond = document.getElementById('cond-mini');

    if (!data) return;

    // Update Header Mini Display
    if (miniTemp) miniTemp.innerText = `${Math.round(data.start.main.temp)}°C`;
    if (miniCond) miniCond.innerText = data.start.weather[0].main;

    // Update Plan Tab Preview
    const preview = document.getElementById('weather-preview');
    const previewIcon = document.getElementById('weather-icon-plan');
    const previewText = document.getElementById('weather-text-plan');

    if (preview) {
        preview.classList.remove('hidden');
        if (previewIcon) {
            const condition = data.end.weather[0].main.toLowerCase();
            let emoji = '☀️';
            if (condition.includes('cloud')) emoji = '☁️';
            else if (condition.includes('rain')) emoji = '🌧️';
            else if (condition.includes('thunder')) emoji = '⛈️';
            previewIcon.innerText = emoji;
        }
        if (previewText) {
            previewText.innerHTML = `${data.end.weather[0].main} · ${Math.round(data.end.main.temp)}°C`;
        }
    }

    if (!container || !card) return;

    // Determine Theme based on condition
    const condition = data.start.weather[0].main.toLowerCase();
    let themeClass = 'bg-gradient-to-br from-blue-400 via-blue-500 to-indigo-600'; // Default Clear
    let weatherEmoji = '☀️';

    if (condition.includes('cloud')) {
        themeClass = 'bg-gradient-to-br from-slate-400 via-slate-500 to-blue-900';
        weatherEmoji = '☁️';
    } else if (condition.includes('rain') || condition.includes('drizzle')) {
        themeClass = 'bg-gradient-to-br from-indigo-700 via-blue-900 to-slate-900';
        weatherEmoji = '🌧️';
    } else if (condition.includes('thunder')) {
        themeClass = 'bg-gradient-to-br from-purple-900 via-slate-900 to-black';
        weatherEmoji = '⛈️';
    }

    // Apply Theme and Animation
    card.className = `relative group mt-4 h-52 rounded-[2rem] overflow-hidden transition-all duration-1000 opacity-100 transform translate-y-0 ${themeClass} shadow-2xl`;

    const getPointHTML = (point, label) => {
        const temp = Math.round(point.main.temp);
        const cond = point.weather[0].main;
        const icon = `https://openweathermap.org/img/wn/${point.weather[0].icon}@2x.png`;
        
        return `
            <div class="flex-1 flex flex-col items-center justify-between p-2 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 transition-transform hover:scale-105 duration-300">
                <span class="text-[9px] font-black uppercase tracking-[0.2em] opacity-60 mb-1">${label}</span>
                <img src="${icon}" class="w-12 h-12 -my-2 drop-shadow-lg" alt="${cond}">
                <div class="text-center">
                    <div class="text-2xl font-bold leading-none">${temp}°</div>
                    <div class="text-[8px] font-bold opacity-80 mt-1 truncate">${cond}</div>
                </div>
            </div>
        `;
    };

    container.innerHTML = `
        <div class="flex flex-col h-full justify-between p-1">
            <div class="flex items-center justify-between px-2 mb-2">
                <div class="flex items-center gap-2">
                    <span class="text-xl">${weatherEmoji}</span>
                    <span class="text-[10px] font-bold tracking-widest uppercase opacity-80">Route Conditions</span>
                </div>
                <span class="text-[10px] bg-white/20 px-2 py-0.5 rounded-full backdrop-blur-sm border border-white/10 font-bold">iCLOUD SYNCED</span>
            </div>
            
            <div class="flex gap-2 h-full">
                ${getPointHTML(data.start, 'Start')}
                ${getPointHTML(data.mid, 'Midpoint')}
                ${getPointHTML(data.end, 'Arrival')}
            </div>
        </div>
    `;

    // Alert check
    const hasAlert = [data.start, data.mid, data.end].some(w => ['Rain', 'Snow', 'Extreme', 'Thunderstorm'].includes(w.weather[0].main));
    const alertBox = document.getElementById('weather-alert');
    if (alertBox) {
        alertBox.classList.toggle('hidden', !hasAlert);
    }
};

/**
 * Update Route Weather Forecast Section (iPhone Style)
 */
export const updateRouteWeatherForecast = (data, routeData) => {
    const forecast = document.getElementById('route-weather-forecast');
    if (!forecast || !data) return;

    // Show the forecast section with animation
    setTimeout(() => {
        forecast.style.opacity = '1';
        forecast.style.transform = 'translateY(0)';
    }, 300);

    // Helper function to get weather emoji
    const getWeatherEmoji = (condition) => {
        const cond = condition.toLowerCase();
        if (cond.includes('clear') || cond.includes('sun')) return '☀️';
        if (cond.includes('cloud')) return '☁️';
        if (cond.includes('rain')) return '🌧️';
        if (cond.includes('thunder') || cond.includes('storm')) return '⛈️';
        if (cond.includes('snow')) return '❄️';
        if (cond.includes('mist') || cond.includes('fog')) return '🌫️';
        return '🌤️';
    };

    // Update Start Point
    const startIcon = document.getElementById('route-weather-start-icon');
    const startTemp = document.getElementById('route-weather-start-temp');
    const startCondition = document.getElementById('route-weather-start-condition');
    const startLocation = document.getElementById('route-weather-start-location');

    if (startIcon) startIcon.textContent = getWeatherEmoji(data.start.weather[0].main);
    if (startTemp) startTemp.textContent = `${Math.round(data.start.main.temp)}°`;
    if (startCondition) startCondition.textContent = data.start.weather[0].main;
    if (startLocation && routeData?.startAddress) {
        const shortAddress = routeData.startAddress.split(',')[0];
        startLocation.textContent = shortAddress;
    }

    // Update Midpoint
    const midIcon = document.getElementById('route-weather-mid-icon');
    const midTemp = document.getElementById('route-weather-mid-temp');
    const midCondition = document.getElementById('route-weather-mid-condition');

    if (midIcon) midIcon.textContent = getWeatherEmoji(data.mid.weather[0].main);
    if (midTemp) midTemp.textContent = `${Math.round(data.mid.main.temp)}°`;
    if (midCondition) midCondition.textContent = data.mid.weather[0].main;

    // Update Destination
    const endIcon = document.getElementById('route-weather-end-icon');
    const endTemp = document.getElementById('route-weather-end-temp');
    const endCondition = document.getElementById('route-weather-end-condition');
    const endLocation = document.getElementById('route-weather-end-location');

    if (endIcon) endIcon.textContent = getWeatherEmoji(data.end.weather[0].main);
    if (endTemp) endTemp.textContent = `${Math.round(data.end.main.temp)}°`;
    if (endCondition) endCondition.textContent = data.end.weather[0].main;
    if (endLocation && routeData?.endAddress) {
        const shortAddress = routeData.endAddress.split(',')[0];
        endLocation.textContent = shortAddress;
    }

    // Update Weather Summary (Wind, Humidity, Visibility)
    const wind = document.getElementById('route-weather-wind');
    const humidity = document.getElementById('route-weather-humidity');
    const visibility = document.getElementById('route-weather-visibility');

    if (wind && data.start.wind) {
        wind.textContent = `${Math.round(data.start.wind.speed * 3.6)} km/h`; // Convert m/s to km/h
    }
    if (humidity && data.start.main) {
        humidity.textContent = `${data.start.main.humidity}%`;
    }
    if (visibility && data.start.visibility) {
        visibility.textContent = `${(data.start.visibility / 1000).toFixed(1)} km`;
    }

    // Check for adverse weather and show advisory
    const advisory = document.getElementById('weather-advisory');
    const advisoryText = document.getElementById('weather-advisory-text');
    const adverseConditions = ['Rain', 'Snow', 'Thunderstorm', 'Extreme', 'Drizzle', 'Mist', 'Fog'];
    
    const hasAdverseWeather = [data.start, data.mid, data.end].some(w => 
        adverseConditions.some(cond => w.weather[0].main.includes(cond))
    );

    if (advisory && advisoryText) {
        if (hasAdverseWeather) {
            advisory.classList.remove('hidden');
            const conditions = [];
            if (adverseConditions.some(cond => data.start.weather[0].main.includes(cond))) {
                conditions.push('starting point');
            }
            if (adverseConditions.some(cond => data.mid.weather[0].main.includes(cond))) {
                conditions.push('midpoint');
            }
            if (adverseConditions.some(cond => data.end.weather[0].main.includes(cond))) {
                conditions.push('destination');
            }
            advisoryText.textContent = `Adverse weather conditions detected at ${conditions.join(', ')}. Please drive carefully and consider postponing if conditions worsen.`;
        } else {
            advisory.classList.add('hidden');
        }
    }
};
