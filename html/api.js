(function() {
'use strict';

// CSRF Token management
let csrfToken = null;

// Get CSRF token on page load
function getCSRFToken() {
    return fetch('api-proxy.php')
        .then(response => response.json())
        .then(data => {
            csrfToken = data.csrf_token;
            console.log('CSRF token loaded');
        })
        .catch(error => {
            console.error('Failed to get CSRF token:', error);
        });
}

// API Configuration
const API_PROXY_URL = "api-proxy.php";
const WEATHER1_URL = "https://api.open-meteo.com/v1/forecast";
const OPENAI_MODEL = "gpt-4";
const SERVICE_OPENAI = "openai";
const SERVICE_WEATHER = "weather";
const API_TYPE_CURRENT = "current";
const API_TYPE_FORECAST = "forecast";
const ZIPCODE_PATTERN = /^\d{5}$/;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes in milliseconds

// State variables
let lat = 0;
let lon = 0;
let weather1Prompt = '';
let weather2Prompt = '';
let openAIoutput = '';
let zipcode = 0;
let isLoading = false;

// Error message display
function showError(message) {
    const $errorDiv = $('#error-message');
    $errorDiv.html(`
        <strong>⚠️ Error:</strong> ${escapeHtml(message)}
        <button type="button" class="btn-close float-end" data-bs-dismiss="alert" aria-label="Close"></button>
    `);
    $errorDiv.removeClass('d-none');
    // Auto-hide after 8 seconds
    setTimeout(() => {
        $errorDiv.addClass('d-none');
    }, 8000);
}

function clearError() {
    $('#error-message').addClass('d-none');
}

// Cache indicator display
function showCacheIndicator(message, isFromCache = false) {
    const $cacheDiv = $('#cache-indicator');
    const icon = isFromCache ? '<i class="bi bi-clock-history"></i>' : '<i class="bi bi-check-circle"></i>';
    $cacheDiv.html(`
        ${icon} <span>${escapeHtml(message)}</span>
        <button type="button" class="btn-close float-end" data-bs-dismiss="alert" aria-label="Close"></button>
    `);
    $cacheDiv.removeClass('d-none');
    if (isFromCache) {
        $cacheDiv.removeClass('alert-success').addClass('alert-info');
    } else {
        $cacheDiv.removeClass('alert-info').addClass('alert-success');
    }
    // Auto-hide after 5 seconds
    setTimeout(() => {
        $cacheDiv.addClass('d-none');
    }, 5000);
}

function clearCacheIndicator() {
    $('#cache-indicator').addClass('d-none');
}

// Format timestamp
function formatTimestamp() {
    const now = new Date();
    return now.toLocaleTimeString('en-US', { 
        hour: 'numeric', 
        minute: '2-digit',
        hour12: true 
    });
}

// Loading state management
function setLoading(loading) {
    isLoading = loading;
    const $button = $('#send');
    const $input = $('#zipcode');
    
    if (loading) {
        $button.prop('disabled', true);
        $input.prop('disabled', true);
        $button.find('.button-text').addClass('d-none');
        $button.find('.spinner-border').removeClass('d-none');
        $button.find('.loading-text').removeClass('d-none');
        clearError(); // Clear any previous errors
        clearCacheIndicator(); // Clear cache indicator
    } else {
        $button.prop('disabled', false);
        $input.prop('disabled', false);
        $button.find('.button-text').removeClass('d-none');
        $button.find('.spinner-border').addClass('d-none');
        $button.find('.loading-text').addClass('d-none');
    }
}

// Simple in-memory cache for API responses
const cache = {
    get: function(key) {
        const item = sessionStorage.getItem(key);
        if (!item) return null;
        const data = JSON.parse(item);
        if (Date.now() > data.expiry) {
            sessionStorage.removeItem(key);
            return null;
        }
        return data;
    },
    set: function(key, value) {
        const data = {
            value: value,
            expiry: Date.now() + CACHE_DURATION,
            timestamp: Date.now()
        };
        sessionStorage.setItem(key, JSON.stringify(data));
    },
    getTimestamp: function(key) {
        const data = this.get(key);
        return data ? data.timestamp : null;
    }
};

// Utility function to escape HTML and prevent XSS
function escapeHtml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function getOpenAI(weather1Prompt, weather2Prompt) {
    console.log("=== Starting OpenAI Request ===");
    console.log("Weather1 Prompt:", weather1Prompt);
    console.log("Weather2 Prompt:", weather2Prompt);
    console.log("CSRF Token:", csrfToken);
    
    const openaiAnswer = {
        model: OPENAI_MODEL,
        messages: [
            { role: "user", content: "Here will be json and give out a 5 sentence summary of the weekly forcast from the information from the json"+JSON.stringify(weather1Prompt) + "Here is more json and information about the same place "+ JSON.stringify(weather2Prompt)}
        ],
    };
    
    console.log("OpenAI Request Payload:", JSON.stringify(openaiAnswer));
    
    const ajaxRequest = $.ajax({
        url: API_PROXY_URL,
        method: "POST",
        contentType: "application/json",
        dataType: "json",
        data: JSON.stringify({
            service: SERVICE_OPENAI,
            data: openaiAnswer,
            csrf_token: csrfToken
        })
    }).done(function(x){  
            console.log("=== OpenAI Response Received ===");
            console.log("Full Response:", x);
            openAIoutput = x.choices[0].message.content;
            console.log("OpenAI test output:", openAIoutput);
            $("#aiResponse").html(`
                <div class="ai-summary-card">
                <h3> AI Weather Summary</h3>
                <p>${escapeHtml(openAIoutput)}</p>
                </div>
            `);
            addToDatabase();
            setLoading(false);  // Clear loading after OpenAI completes
        }).fail(function(jqXHR, textStatus, errorThrown){
            console.error("=== OpenAI Request Failed ===");
            console.error("Status:", jqXHR.status);
            console.error("Status Text:", jqXHR.statusText);
            console.error("Response Text:", jqXHR.responseText);
            console.error("Error:", errorThrown);
            
            let aiErrorMsg = "AI weather summary unavailable. ";
            if (jqXHR.status === 429) {
                aiErrorMsg += "Rate limit reached. Please try again in a few minutes.";
            } else if (jqXHR.status === 401 || jqXHR.status === 403) {
                aiErrorMsg += "API authentication failed. Please check configuration.";
            } else if (jqXHR.status === 500) {
                aiErrorMsg += "OpenAI service error. Please try again later.";
            } else {
                aiErrorMsg += "Service temporarily unavailable.";
            }
            
            // Show error in both alert and card
            showError(aiErrorMsg);
            $("#aiResponse").html(`
                <div class="ai-summary-card" style="background: linear-gradient(135deg, #ff6b6b 0%, #ee5a6f 100%);">
                <h3>⚠️ AI Summary Unavailable</h3>
                <p>${escapeHtml(aiErrorMsg)}</p>
                </div>
            `);
            setLoading(false);
        });
}

function getWeather2(zipcode) {
    // Validate zipcode format (5 digits)
    if (!ZIPCODE_PATTERN.test(zipcode)) {
        console.error("Invalid zipcode format. Must be 5 digits.");
        showError("Please enter a valid 5-digit US zipcode.");
        return;
    }
    
    // Check cache first
    const cacheKey = `weather_${zipcode}`;
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
        console.log("Using cached weather data");
        const timestamp = new Date(cachedData.timestamp);
        const timeStr = timestamp.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
        showCacheIndicator(`Using cached data from ${timeStr}`, true);
        setLoading(true);
        // Small delay to show loading state even for cached data
        setTimeout(() => {
            processWeatherData(cachedData.value);
            // Don't call setLoading(false) here - let OpenAI handle it
        }, 300);
        return;
    }
    
    setLoading(true);
    
    $.ajax({
        url: API_PROXY_URL,
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            service: SERVICE_WEATHER,
            zipcode: zipcode,
            apiType: API_TYPE_CURRENT,
            csrf_token: csrfToken
        }),
        dataType: "json"
    })
    .done(function(data) {   
        console.log('Weather API Response:', data);
        // Cache the response
        cache.set(`weather_${zipcode}`, data);
        const timeStr = formatTimestamp();
        showCacheIndicator(`Data updated at ${timeStr}`, false);
        processWeatherData(data);
        // Don't call setLoading(false) here - let OpenAI completion handle it
    })
    .fail(function(jqXHR, textStatus, errorThrown){
            console.error("Weather request failed:");
            console.error("Status:", jqXHR.status);
            console.error("Status Text:", jqXHR.statusText);
            console.error("Response Text:", jqXHR.responseText);
            console.error("Text Status:", textStatus);
            console.error("Error Thrown:", errorThrown);
            
            let errorMsg = "Weather request failed. ";
            if (jqXHR.status === 404) {
                errorMsg += "Zipcode not found. Please check the zipcode and try again.";
            } else if (jqXHR.status === 403) {
                errorMsg += "Access denied. Please check your API configuration.";
            } else if (jqXHR.status === 429) {
                errorMsg += "Rate limit exceeded. Please wait a moment and try again.";
            } else if (jqXHR.status === 500) {
                errorMsg += "Server error. Please try again later.";
            } else if (jqXHR.status === 0) {
                errorMsg += "Network error. Please check your internet connection.";
            } else {
                errorMsg += "Unexpected error (Status: " + jqXHR.status + "). Please try again.";
            }
            showError(errorMsg);
            setLoading(false);
        });
}

function processWeatherData(data) {
        lon = data.coord.lon;
        lat = data.coord.lat;
        getForecast(lat, lon);
        getWeather(lat, lon);

        const temperature = Math.round(data.main.temp);
        const feelsLike = Math.round(data.main.feels_like);
        const humidity = data.main.humidity;
        const windSpeed = Math.round(data.wind.speed);
        const tempMin = Math.round(data.main.temp_min);
        const tempMax = Math.round(data.main.temp_max);
        const city = data.name;
        const description = data.weather[0].description;
        const iconUrl = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;

        $("#current-weather").html(`
            <div class ="current-weather-card">
            <h2> ${escapeHtml(city)}</h2>
            <img src="${iconUrl}" alt="${escapeHtml(description)}" width="100" >
            <div class="current-temp">${temperature}°F</div>
            <p class = "description">${escapeHtml(description)}</p>
 
        <div class="weather-details">
            <div class="detail-item">
                <div class ="label"> Feels like </div>
                <div class="value">${feelsLike}°F</div>
            </div>

            <div class = "detail-item">
                <div class="label"> Daily High / Low </div>
                <div class="value">${tempMax}°F / ${tempMin}°F</div>
            </div>

            <div class = "detail-item">
                <div class="label"> Humidity </div>
                <div class="value">${humidity}%</div>
            </div>

            <div class = "detail-item">
                <div class="label"> Wind Speed </div>
                <div class="value">${windSpeed} mph</div>
            </div>
        </div>
    </div>

        `)
}
function getForecast(lat, lon) {
    $.ajax({
        url: API_PROXY_URL,
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            service: SERVICE_WEATHER,
            zipcode: lat + "," + lon,
            apiType: API_TYPE_FORECAST,
            csrf_token: csrfToken
        }),
        dataType: "json"
    })
    .done(function(data) {   
        const descriptions = [];
        const temperatures = [];
        const seenDates = [];
        const icons = []; 
        const precipChances = [];

        data.list.forEach(item => {
            const date = item.dt_txt.substring(0, 10);

            if (!seenDates.includes(date)) { 
                seenDates.push(date);
                descriptions.push(item.weather[0].description);
                icons.push(item.weather[0].icon);
                temperatures.push(Math.round(item.main.temp));
                precipChances.push(item.pop * 100);

            }
        });
        console.log("Seen Dates:", data.list);
        for (let i = 0; i < data.list.length; i++) {
            weather2Prompt += data.list[i].weather[0].description + ", ";
        }
        console.log("Weather2 Prompt:", weather2Prompt);
        $("#forecast").append(`
            <h3>6-Day Forecast for ${data.city.name}</h3>
        `);

        for (let i = 0; i < descriptions.length; i++) {
            const iconUrl = `https://openweathermap.org/img/wn/${icons[i]}@2x.png`;
            const dateObj = new Date(seenDates[i]);
            const dayOfWeek = dateObj.toLocaleDateString('en-US', { weekday: 'long' });
            const monthDay = dateObj.toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
            const displayDate = `${dayOfWeek}, ${monthDay}`;

            $("#forecast").append(`
                <div class="forecast-card">
                    <h4>${displayDate}</h4>
                    <img src="${iconUrl}" alt="${escapeHtml(descriptions[i])}" width="80" height="80">
                    <div class="temperature">${temperatures[i]}°F</div>
                    <p class="description">${escapeHtml(descriptions[i])}</p>
                    <div class="precip-chance"> Precipitation Chance: ${precipChances[i]}%</div>
                </div>
            `);
        }
    })
    .fail(function(errorThrown){
        console.error("Weather request failed:", errorThrown);
    });
}

function getWeather(lat, lon) {
    $.ajax({
        url: WEATHER1_URL,
        method: "GET",
        data: {
            latitude: lat,
            longitude: lon,
            daily: "weather_code"
        }
    }).done(function(data) {
            weather1Prompt = "Here are the weather codes" + data.daily.weather_code;
            getOpenAI(weather1Prompt, weather2Prompt);
        }).fail(function(errorThrown) {
            console.error("Weather API request failed:", errorThrown);
        });
}

function addToDatabase() {
    $.ajax({
        url: "/final.php/addLog",
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            request: zipcode,
            weather1: weather1Prompt,
            weather2: weather2Prompt,
            openai: openAIoutput
        })
    })
    .done(function(data) {
        console.log("Log added to database");
    }).fail(function(jqXHR, textStatus, errorThrown) {
        console.error("Failed to add log to database:");
        console.error("Status:", jqXHR.status);
        console.error("Error:", errorThrown);
        // Don't show alert to user - logging is non-critical
    });

}

// Initialize CSRF token on load
getCSRFToken();

$(document).ready(function() {
    $("#send").click(function () {
        // Prevent multiple submissions
        if (isLoading) {
            return;
        }
        
        zipcode = $("#zipcode").val();
        if (!zipcode.trim()) {
            showError("Please enter a zipcode to get weather information.");
            return;
        }
        $("#input-area h3").remove();
        $("#aiResponse p").remove();
        $("#forecast").html("");

        getWeather2(zipcode);
    });
    
    // Add Enter key support
    $("#zipcode").on('keypress', function(e) {
        if (e.which === 13 && !isLoading) {
            $("#send").click();
        }
    });
});

})(); // End IIFE