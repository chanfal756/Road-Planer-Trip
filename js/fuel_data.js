/**
 * Local Dataset: Province and City Specific Fuel Prices
 * These are base prices adjusted by regional surcharges.
 */

export const cityFuelPrices = {
    "Karachi": 272.50,
    "Lahore": 275.10,
    "Islamabad": 278.40,
    "Rawalpindi": 278.40,
    "Peshawar": 281.20,
    "Quetta": 285.50,
    "Multan": 277.80,
    "Faisalabad": 276.90,
    "Sialkot": 276.50,
    "Gujranwala": 275.80,
    "Murree": 283.40,
    "Gilgit": 292.10,
    "Skardu": 298.50,
    "Hyderabad": 274.20,
    "Sukkur": 279.10,
};

export const getBasePrice = (cityName) => {
    // Try to find the city in our mapping
    for (const city in cityFuelPrices) {
        if (cityName.toLowerCase().includes(city.toLowerCase())) {
            return cityFuelPrices[city];
        }
    }
    return 275.00; // Default average if city not found
};
