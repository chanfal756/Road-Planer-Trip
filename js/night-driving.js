/**
 * Night Driving Risk Score Calculator
 * Analyzes route timing vs sunset to determine night-driving risk
 * 
 * Risk Levels:
 * - LOW: Trip ends before sunset (Green)
 * - MEDIUM: Up to 30% of trip after sunset (Yellow)
 * - HIGH: More than 30% of trip after sunset (Red)
 */

const SUNSET_API_URL = 'https://api.sunrise-sunset.org/json';

/**
 * Calculate Night Driving Risk Score
 * @param {Object} routeData - Route information from Google Directions API
 * @param {Date} departureTime - User's planned departure time (defaults to now)
 * @returns {Promise<Object>} Risk score data with level, percentage, and metadata
 */
export const calculateNightDrivingRisk = async (routeData, departureTime = new Date()) => {
    try {
        // Extract route duration in seconds
        const totalDurationSeconds = routeData.legs.reduce((sum, leg) => sum + leg.duration.value, 0);
        
        // Calculate estimated arrival time
        const estimatedArrivalTime = new Date(departureTime.getTime() + (totalDurationSeconds * 1000));
        
        // Get destination coordinates (last leg's end location)
        const lastLeg = routeData.legs[routeData.legs.length - 1];
        const destLat = typeof lastLeg.end_location.lat === 'function' 
            ? lastLeg.end_location.lat() 
            : lastLeg.end_location.lat;
        const destLng = typeof lastLeg.end_location.lng === 'function' 
            ? lastLeg.end_location.lng() 
            : lastLeg.end_location.lng;
        
        // Fetch sunset time for destination
        const sunsetData = await fetchSunsetTime(destLat, destLng, estimatedArrivalTime);
        
        if (!sunsetData || !sunsetData.sunsetTime) {
            return createFallbackRiskScore(departureTime, estimatedArrivalTime);
        }
        
        // Calculate night driving metrics
        const riskMetrics = calculateRiskMetrics(
            departureTime,
            estimatedArrivalTime,
            sunsetData.sunsetTime,
            totalDurationSeconds
        );
        
        return {
            ...riskMetrics,
            sunsetTime: sunsetData.sunsetTime,
            arrivalTime: estimatedArrivalTime,
            departureTime: departureTime,
            isFallback: false
        };
        
    } catch (error) {
        console.error('Night driving risk calculation failed:', error);
        return createFallbackRiskScore(departureTime, new Date());
    }
};

/**
 * Fetch sunset time from sunrise-sunset.org API
 * @param {number} lat - Latitude
 * @param {number} lng - Longitude
 * @param {Date} date - Date to check sunset for
 * @returns {Promise<Object>} Sunset data
 */
const fetchSunsetTime = async (lat, lng, date) => {
    try {
        // Format date as YYYY-MM-DD
        const dateStr = date.toISOString().split('T')[0];
        
        const response = await fetch(
            `${SUNSET_API_URL}?lat=${lat}&lng=${lng}&date=${dateStr}&formatted=0`,
            { timeout: 5000 } // 5 second timeout
        );
        
        if (!response.ok) {
            throw new Error('Sunset API request failed');
        }
        
        const data = await response.json();
        
        if (data.status !== 'OK') {
            throw new Error('Invalid sunset API response');
        }
        
        // Parse sunset time (returned in UTC ISO format)
        const sunsetTime = new Date(data.results.sunset);
        
        return {
            sunsetTime: sunsetTime,
            sunrise: new Date(data.results.sunrise),
            dayLength: data.results.day_length
        };
        
    } catch (error) {
        console.warn('Sunset API fetch failed, using fallback:', error.message);
        return null;
    }
};

/**
 * Calculate risk metrics based on trip timing vs sunset
 * @param {Date} departure - Departure time
 * @param {Date} arrival - Estimated arrival time
 * @param {Date} sunset - Sunset time at destination
 * @param {number} totalDurationSeconds - Total trip duration in seconds
 * @returns {Object} Risk metrics
 */
const calculateRiskMetrics = (departure, arrival, sunset, totalDurationSeconds) => {
    // Case 1: Trip ends before sunset - LOW RISK
    if (arrival <= sunset) {
        return {
            level: 'LOW',
            percentage: 0,
            nightDrivingMinutes: 0,
            totalTripMinutes: Math.round(totalDurationSeconds / 60),
            message: 'Trip completes before sunset. Safe daylight driving.',
            color: 'green',
            icon: '☀️'
        };
    }
    
    // Case 2: Trip starts before sunset but ends after - MIXED
    if (departure < sunset && arrival > sunset) {
        const nightDrivingSeconds = Math.floor((arrival - sunset) / 1000);
        const nightPercentage = (nightDrivingSeconds / totalDurationSeconds) * 100;
        
        const nightMinutes = Math.round(nightDrivingSeconds / 60);
        const totalMinutes = Math.round(totalDurationSeconds / 60);
        
        if (nightPercentage <= 30) {
            return {
                level: 'MEDIUM',
                percentage: Math.round(nightPercentage),
                nightDrivingMinutes: nightMinutes,
                totalTripMinutes: totalMinutes,
                message: `${nightMinutes} min of night driving. Arrive before dark if possible.`,
                color: 'yellow',
                icon: '🌆'
            };
        } else {
            return {
                level: 'HIGH',
                percentage: Math.round(nightPercentage),
                nightDrivingMinutes: nightMinutes,
                totalTripMinutes: totalMinutes,
                message: `${nightMinutes} min of night driving. Consider earlier departure.`,
                color: 'red',
                icon: '🌙'
            };
        }
    }
    
    // Case 3: Entire trip is after sunset - HIGH RISK
    if (departure >= sunset) {
        const totalMinutes = Math.round(totalDurationSeconds / 60);
        return {
            level: 'HIGH',
            percentage: 100,
            nightDrivingMinutes: totalMinutes,
            totalTripMinutes: totalMinutes,
            message: 'Entire trip in darkness. Extra caution required.',
            color: 'red',
            icon: '🌙'
        };
    }
    
    // Fallback
    return {
        level: 'UNKNOWN',
        percentage: 0,
        nightDrivingMinutes: 0,
        totalTripMinutes: Math.round(totalDurationSeconds / 60),
        message: 'Unable to determine night risk.',
        color: 'gray',
        icon: '❓'
    };
};

/**
 * Create fallback risk score when API fails
 * Uses simple time-of-day heuristic
 */
const createFallbackRiskScore = (departure, arrival) => {
    const arrivalHour = arrival.getHours();
    const departureHour = departure.getHours();
    
    // Simple heuristic: 6 PM to 6 AM is night time
    const isNightArrival = arrivalHour >= 18 || arrivalHour < 6;
    const isNightDeparture = departureHour >= 18 || departureHour < 6;
    
    if (!isNightArrival) {
        return {
            level: 'LOW',
            percentage: 0,
            nightDrivingMinutes: 0,
            totalTripMinutes: 0,
            message: 'Estimated daytime arrival (sunset data unavailable).',
            color: 'green',
            icon: '☀️',
            isFallback: true
        };
    } else if (isNightDeparture) {
        return {
            level: 'HIGH',
            percentage: 100,
            nightDrivingMinutes: 0,
            totalTripMinutes: 0,
            message: 'Night trip detected (sunset data unavailable).',
            color: 'red',
            icon: '🌙',
            isFallback: true
        };
    } else {
        return {
            level: 'MEDIUM',
            percentage: 50,
            nightDrivingMinutes: 0,
            totalTripMinutes: 0,
            message: 'Possible night driving (sunset data unavailable).',
            color: 'yellow',
            icon: '🌆',
            isFallback: true
        };
    }
};

/**
 * Update Night Driving Risk UI Component
 * @param {Object} riskData - Risk score data from calculateNightDrivingRisk
 */
export const updateNightDrivingUI = (riskData) => {
    const container = document.getElementById('night-risk-container');
    if (!container) {
        console.warn('Night driving risk UI container not found');
        return;
    }
    
    if (!riskData) {
        container.classList.add('hidden');
        return;
    }
    
    // Show container
    container.classList.remove('hidden');
    
    // Color mapping
    const colorClasses = {
        green: {
            bg: 'bg-emerald-50',
            border: 'border-emerald-200',
            text: 'text-emerald-800',
            badge: 'bg-emerald-500'
        },
        yellow: {
            bg: 'bg-amber-50',
            border: 'border-amber-200',
            text: 'text-amber-800',
            badge: 'bg-amber-500'
        },
        red: {
            bg: 'bg-red-50',
            border: 'border-red-200',
            text: 'text-red-800',
            badge: 'bg-red-500'
        },
        gray: {
            bg: 'bg-slate-50',
            border: 'border-slate-200',
            text: 'text-slate-800',
            badge: 'bg-slate-500'
        }
    };
    
    const colors = colorClasses[riskData.color] || colorClasses.gray;
    
    // Format times
    const arrivalTimeStr = riskData.arrivalTime 
        ? riskData.arrivalTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
        : '--';
    
    const sunsetTimeStr = riskData.sunsetTime 
        ? riskData.sunsetTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
        : '--';
    
    // Update UI
    container.className = `p-4 rounded-2xl border ${colors.bg} ${colors.border} transition-all duration-300`;
    
    container.innerHTML = `
        <div class="flex items-start justify-between mb-3">
            <div class="flex items-center gap-2">
                <span class="text-2xl">${riskData.icon}</span>
                <div>
                    <h4 class="text-xs font-bold ${colors.text} uppercase tracking-wider">Night Driving Risk</h4>
                    <div class="flex items-center gap-2 mt-1">
                        <span class="inline-block px-2 py-0.5 ${colors.badge} text-white text-[8px] font-black rounded-full uppercase">
                            ${riskData.level}
                        </span>
                        ${riskData.percentage > 0 ? `<span class="text-[10px] font-bold ${colors.text}">${riskData.percentage}% after dark</span>` : ''}
                    </div>
                </div>
            </div>
        </div>
        
        <p class="text-[10px] ${colors.text} font-medium leading-relaxed mb-3">
            ${riskData.message}
        </p>
        
        <div class="grid grid-cols-2 gap-2 text-[9px]">
            <div class="flex flex-col">
                <span class="text-slate-400 font-bold uppercase mb-0.5">Arrival Time</span>
                <span class="${colors.text} font-black">${arrivalTimeStr}</span>
            </div>
            ${!riskData.isFallback ? `
            <div class="flex flex-col">
                <span class="text-slate-400 font-bold uppercase mb-0.5">Sunset Time</span>
                <span class="${colors.text} font-black">${sunsetTimeStr}</span>
            </div>
            ` : ''}
        </div>
        
        ${riskData.level === 'HIGH' ? `
        <div class="mt-3 pt-3 border-t ${colors.border}">
            <div class="flex items-start gap-2">
                <span class="text-xs">💡</span>
                <div class="text-[9px] ${colors.text} font-medium">
                    <strong>Safety Tips:</strong> Ensure headlights work, reduce speed, increase following distance, and take regular breaks.
                </div>
            </div>
        </div>
        ` : ''}
    `;
    
    // Add fade-in animation
    container.style.opacity = '0';
    container.style.transform = 'translateY(10px)';
    setTimeout(() => {
        container.style.opacity = '1';
        container.style.transform = 'translateY(0)';
        container.style.transition = 'all 0.5s ease-out';
    }, 100);
};

/**
 * Format time difference in human-readable format
 */
const formatTimeDifference = (minutes) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    
    if (hours > 0) {
        return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
};
