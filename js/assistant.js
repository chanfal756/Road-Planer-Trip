/**
 * Logic-based AI Trip Assistant
 * Analyzes route data and provides insights via interactive chat.
 */

let currentRouteData = null;

export const initAssistant = () => {
    const toggle = document.getElementById('assistant-toggle');
    const container = document.getElementById('assistant-container');
    const input = document.getElementById('assistant-input');
    const sendBtn = document.getElementById('send-btn');

    toggle.addEventListener('click', () => {
        const isHidden = container.classList.contains('translate-y-12');
        container.classList.toggle('translate-y-12', !isHidden);
        container.classList.toggle('opacity-0', !isHidden);
        container.classList.toggle('pointer-events-none', !isHidden);
    });

    const handleSend = () => {
        const text = input.value.trim();
        if (!text) return;
        
        appendMessage(text, 'user');
        input.value = '';
        
        setTimeout(() => {
            const response = processQuery(text);
            appendMessage(response, 'bot');
        }, 600);
    };

    sendBtn.addEventListener('click', handleSend);
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
    });
};

export const setAssistantData = (data) => {
    currentRouteData = data;
    // Auto-update message if we just generated a route
    if (data) {
        let welcome = `I've analyzed your trip to ${data.end}. It's a ${data.distance} journey.`;
        if (data.risks && data.risks.length > 0) {
            welcome += ` ⚠️ CAUTION: I've detected ${data.risks.length} accident-prone zones on this path. Check the advisory for details.`;
        }
        appendMessage(welcome, 'bot');
    }
};

const processQuery = (query) => {
    const q = query.toLowerCase();
    
    if (!currentRouteData) {
        return "I need a route planned first to give you specific insights. Where are you heading?";
    }

    if (q.includes('fuel') || q.includes('cost')) {
        return `Based on your efficiency settings, it'll cost around ${currentRouteData.fuelCost}. I've found some fuel stops along your route—click the 'Find Stops ⛽' button in the plan tab to see them on the map.`;
    }

    if (q.includes('safety') || q.includes('risk') || q.includes('accident') || q.includes('danger')) {
        if (currentRouteData.risks && currentRouteData.risks.length > 0) {
            const names = currentRouteData.risks.map(r => r.name).join(', ');
            return `I've detected ${currentRouteData.risks.length} accident-prone zones: ${names}. Please exercise extreme caution, especially in ${currentRouteData.risks[0].name}.`;
        }
        return "Your current route looks relatively safe from known major hotspots. Still, stay alert!";
    }

    if (q.includes('rest') || q.includes('break') || q.includes('stop')) {
        const hours = parseFloat(currentRouteData.duration);
        const stops = Math.floor(hours / 2.5);
        let msg = stops > 0 
            ? `For a ${currentRouteData.duration} trip, I recommend at least ${stops} rest stops. Every 2-3 hours is ideal for safety.`
            : "This is a relatively short trip, but a quick stretch halfway is always good!";
        
        if (currentRouteData.risks && currentRouteData.risks.length > 0) {
            msg += " Given the high-risk zones ahead, more frequent breaks will help you stay sharp.";
        }
        return msg;
    }

    if (q.includes('weather')) {
        return "The weather looks stable for most of your route, but check the 'Analytics' tab for a detailed breakdown of conditions at your midpoint and arrival.";
    }

    return "I'm analyzing your trip data. You can ask me about fuel costs, safety risks, or recommended rest stops!";
};

const appendMessage = (text, sender) => {
    const chat = document.getElementById('assistant-chat');
    const msg = document.createElement('div');
    
    if (sender === 'user') {
        msg.className = "bg-blue-600 text-white p-3 rounded-2xl rounded-tr-none shadow-sm text-right self-end ml-12";
    } else {
        msg.className = "bg-white/80 p-3 rounded-2xl rounded-tl-none shadow-sm text-slate-700 mr-12";
    }
    
    msg.innerText = text;
    chat.appendChild(msg);
    chat.scrollTop = chat.scrollHeight;
};
