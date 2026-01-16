/**
 * Trip Analytics and Visualization
 */

export const updateAnalytics = (history = [], currentTrip = null) => {
    // Merge history with current trip for live preview if needed
    const allTrips = [...history];
    if (currentTrip) {
        // If it's a preview, we don't save it but we show its impact
        allTrips.push(currentTrip);
    }

    const totalDistance = allTrips.reduce((acc, trip) => {
        const val = parseFloat(String(trip.distance).replace(/[^0-9.]/g, '')) || 0;
        return acc + val;
    }, 0);

    const totalTrips = allTrips.length;

    // Update numbers
    const tripsEl = document.getElementById('total-trips');
    const distEl = document.getElementById('total-dist');
    
    if (tripsEl) tripsEl.innerText = totalTrips;
    if (distEl) distEl.innerText = Math.round(totalDistance).toLocaleString();

    // Update Chart (CSS Bars)
    const chart = document.getElementById('stats-chart');
    if (chart) {
        chart.innerHTML = '';
        
        if (allTrips.length === 0) {
            chart.innerHTML = `
                <div class="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-bold uppercase tracking-widest opacity-40">
                    No Data Available
                </div>
            `;
            return;
        }

        // Last 7 trips for the chart
        const recent = allTrips.slice(-7);
        const maxDist = Math.max(...recent.map(t => parseFloat(String(t.distance).replace(/[^0-9.]/g, '')) || 1));

        recent.forEach((trip, i) => {
            const dist = parseFloat(String(trip.distance).replace(/[^0-9.]/g, '')) || 0;
            const height = (dist / maxDist) * 100;
            const isCurrent = currentTrip && (i === recent.length - 1);
            
            const barContainer = document.createElement('div');
            barContainer.className = "flex flex-1 flex-col items-center gap-2 group relative h-full justify-end";
            
            const bar = document.createElement('div');
            // iOS style gradient bars
            bar.className = `w-full max-w-[24px] rounded-t-lg transition-all duration-700 ease-out cursor-help shadow-lg ${isCurrent ? 'bg-gradient-to-t from-emerald-500 to-teal-400 animate-pulse' : 'bg-gradient-to-t from-blue-600 to-indigo-400 opacity-80 group-hover:opacity-100'}`;
            
            // Animation start
            bar.style.height = '0%';
            setTimeout(() => {
                bar.style.height = `${Math.max(height, 8)}%`;
            }, 50 * i);

            bar.title = `${trip.end}: ${trip.distance}`;

            const label = document.createElement('span');
            label.className = `text-[7px] font-black uppercase mt-2 tracking-tighter ${isCurrent ? 'text-emerald-400' : 'text-slate-500'}`;
            label.innerText = (trip.end || 'UNK').slice(0, 3);

            barContainer.appendChild(bar);
            barContainer.appendChild(label);
            chart.appendChild(barContainer);
        });
    }
};

export const exportTrip = (tripData) => {
    if (!tripData) return;
    
    const summary = `
🚗 ROADWIZARD JOURNEY SUMMARY
----------------------------
Dest: ${tripData.end}
Dist: ${tripData.distance}
Time: ${tripData.duration}
Fuel Cost: ${tripData.fuelCost}
----------------------------
Generated with RoadWizard Pro
    `.trim();

    // Copy to clipboard
    navigator.clipboard.writeText(summary).then(() => {
        alert("Trip summary copied to clipboard! 📋");
    });
};
