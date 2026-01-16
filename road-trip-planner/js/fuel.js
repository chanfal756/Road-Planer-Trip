import { getBasePrice } from './fuel_data.js';

export const calculateFuel = (distanceText, avgKmPerLiter, pricePerLiter, cityName = '') => {
    // If pricePerLiter is not provided or zero, use city data
    const effectivePrice = (pricePerLiter && pricePerLiter > 0) ? pricePerLiter : getBasePrice(cityName);

    if (!distanceText || !avgKmPerLiter) return null;

    // Parse distance (e.g., "358 km" -> 358)
    const distanceKm = parseFloat(distanceText.replace(/[^0-9.]/g, ''));
    
    if (isNaN(distanceKm) || isNaN(avgKmPerLiter)) return null;

    const fuelUsed = distanceKm / avgKmPerLiter;
    const totalCost = fuelUsed * effectivePrice;

    return {
        fuelUsed: fuelUsed.toFixed(2),
        totalCost: Math.round(totalCost).toLocaleString(),
        appliedPrice: effectivePrice
    };
};

export const validateFuelInputs = (avg, price) => {
    return avg > 0;
};
