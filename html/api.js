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
        return data.value;
    },
    set: function(key, value) {
        const data = {
            value: value,
            expiry: Date.now() + CACHE_DURATION
        };
        sessionStorage.setItem(key, JSON.stringify(data));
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
    const openaiAnswer = {
        model: OPENAI_MODEL,
        messages: [
            { role: "user", content: "Here will be json and give out a 5 sentence summary of the weekly forcast from the information from the json"+JSON.stringify(weather1Prompt) + "Here is more json and information about the same place "+ JSON.stringify(weather2Prompt)}
        ],
    };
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
            openAIoutput = x.choices[0].message.content;
            console.log("OpenAI test output:", openAIoutput);
            $("#aiResponse").html(`
                <div class="ai-summary-card">
                <h3> AI Weather Summary</h3>
                <p>${escapeHtml(openAIoutput)}</p>
                </div>
            `);
            addToDatabase();
        }).fail(function(jqXHR, textStatus, errorThrown){
            console.error("OpenAI request failed:");
            console.error("Status:", jqXHR.status);
            console.error("Status Text:", jqXHR.statusText);
            console.error("Response Text:", jqXHR.responseText);
            console.error("Error:", errorThrown);
        });
}

function getWeather2(zipcode) {
    // Validate zipcode format (5 digits)
    if (!ZIPCODE_PATTERN.test(zipcode)) {
        console.error("Invalid zipcode format. Must be 5 digits.");
        alert("Please enter a valid 5-digit US zipcode.");
        return;
    }
    
    // Check cache first
    const cacheKey = `weather_${zipcode}`;
    const cachedData = cache.get(cacheKey);
    if (cachedData) {
        console.log("Using cached weather data");
        processWeatherData(cachedData);
        return;
    }
    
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
        processWeatherData(data);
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
                errorMsg += "Zipcode not found.";
            } else if (jqXHR.status === 500) {
                errorMsg += "Server error. Check API configuration.";
            } else if (jqXHR.status === 0) {
                errorMsg += "Network error or CORS issue.";
            } else {
                errorMsg += "Status: " + jqXHR.status;
            }
            alert(errorMsg);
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
        zipcode = $("#zipcode").val();
        if (!zipcode.trim()) {
            alert("Please enter zipcode");
            return;
        }
        $("#input-area h3").remove();
        $("#aiResponse p").remove();
        $("#forecast").html("");

        getWeather2(zipcode);
    });
});

})(); // End IIFE