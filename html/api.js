var openAIURL="https://api.openai.com/v1/responses";
var weather1URL="https://api.open-meteo.com/v1/forecast";
var weather2URL = "https://api.openweathermap.org/data/2.5/weather"
var forcastURL = "https://api.openweathermap.org/data/2.5/forecast"
var dfCounter=0;
var errorCounter=0;
var latitude = 39.7456;
var longitude = -97.0892;
let lat = 0;
let lon = 0;
var proceessRunCounter=0;
var loadCounter=0;
var loadRunCounter=0;
let networkCounter = 0;
let lastTx = 0;
let lastRx = 0;
let lastTime = Date.now();

const weatherPrompt = `You are a helpful assistant. Given the following JSON and weather_code mapping, parse the data and return (A) a one-sentence summary for every day, (B) a short paragraph summary of the upcoming week, and (C) a per-day list with date, human-readable description, and a one-line practical advice (e.g., bring an umbrella, expect snow, drive carefully, wear a coat).

JSON:
{
  "daily": {
    "time": [
      "2025-11-20",
      "2025-11-21",
      "2025-11-22",
      "2025-11-23",
      "2025-11-24",
      "2025-11-25",
      "2025-11-26"
    ],
    "weather_code": [85, 0, 3, 3, 71, 61, 45]
  }
}

Weather code mapping (WMO-like):
0: Clear sky
1: Mainly clear
2: Partly cloudy
3: Overcast
45: Fog
48: Depositing rime fog
51: Light drizzle
53: Moderate drizzle
55: Heavy drizzle
56: Light freezing drizzle
57: Heavy freezing drizzle
61: Slight rain
63: Moderate rain
65: Heavy rain
66: Light freezing rain
67: Heavy freezing rain
71: Light snowfall
73: Moderate snowfall
75: Heavy snowfall
77: Snow grains
80: Rain showers — slight
81: Rain showers — moderate
82: Rain showers — violent
85: Snow showers — slight
86: Snow showers — heavy
95: Thunderstorm — slight or moderate
96: Thunderstorm with slight hail
99: Thunderstorm with heavy hail

Instructions:
- Map each numeric code from the JSON to the description above.
- Make the "today" sentence start with the date (first date in the time array).
- Keep the plain-text block concise (no more than ~6 sentences).
- Do not add any extra commentary outside the requested plain-text block and the compact JSON.
- Don't create an json structure in your answer; just provide the plain-text response as specified.`;

function getOpenAI(userPrompt){
    const openaiAnswer = {
        model: "gpt-5",
        input: [
            { role: "user", content: JSON.stringify(userPrompt)}//weatherPrompt }
        ],
    };
    a=$.ajax({
        url: openAIURL,
        method: "POST",
        contentType: "application/json",
        headers: {
            "Authorization": "Bearer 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"
        },
    data: JSON.stringify(openaiAnswer)
    }).done(function(x){  
            const openAIoutput = x.output[1].content[0].text;
            console.log("OpenAI test output:", openAIoutput);
            $("#forecast").append(`
                <div style="margin-top: 20px; font-size: 16px; white-space: pre-wrap;">${openAIoutput}</div>
            `);
        }).fail(function(errorThrown){
            console.error("OpenAI request failed:", errorThrown);
        });
}

function getWeather2(zipcode) {
    $.ajax({
        url: weather2URL,
        method: "GET",
        data: {
            zip: zipcode,
            appid: "e81fed8a1312d1c77b92cf11e4417e71"
        }
    })
    .done(function(data) {   
        lon = data.coord.lon;
        lat = data.coord.lat;
        getForecast(lat, lon);
        getWeather(lat, lon);
    })
    .fail(function(errorThrown){
            console.error("Weather request failed:", errorThrown);
        });
}
function getForecast(lat, lon) {
    $.ajax({
        url: forcastURL,
        method: "GET",
        data: {
            lat: lat,
            lon: lon,
            appid: "e81fed8a1312d1c77b92cf11e4417e71"
        }
    })
    .done(function(data) {   
        const descriptions = [];
        const temps = []
        const seenDates = new Set();
        const icons = []; 

        data.list.forEach(item => {
            const date = item.dt_txt.substring(0, 10);
            if (!seenDates.has(date)) {
                seenDates.add(date);
                descriptions.push(item.weather[0].description);
                icons.push(item.weather[0].icon);
                temps.push(Math.round(item.main.temp - 273.15));
            }
        });
        getOpenAI(data);
        $("#forecast").append(`
            <h3 style="grid-column: 1/-1; text-align: center; color: #667eea;">6-Day Forecast for ${data.city.name}</h3>
        `);
        
        const dates = Array.from(seenDates);
        for (let i = 0; i < descriptions.length; i++) {
            const iconUrl = `https://openweathermap.org/img/wn/${icons[i]}@2x.png`;
            const dateObject = new Date(dates[i]);
            const dayOfWeek = dateObject.toLocaleDateString('en-US', { weekday: 'long' });
            monthDay = dateObject.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
            const displayDate = `${dayOfWeek}, ${monthDay}`;
            
            $("#forecast").append(`
                <div class="forecast-card">
                    <h4>${displayDate}</h4>
                    <img src="${iconUrl}" alt="${descriptions[i]}" width="80" height="80">
                    <div style="font-size: 2.2rem; font-weight: bold; color: #667eea; margin: 10px 0;">${temps[i]}°C</div>
                    <p>${descriptions[i]}</p>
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
        url: weather1URL,
        method: "GET",
        data: {
            latitude: lat,
            longitude: lon,
            daily: "weather_code"
        }
    }).done(function(data) {
            const weatherJSON = JSON.stringify(data.daily);
            getOpenAI(data.daily);
        }).fail(function(errorThrown) {
            console.error("Weather API request failed:", errorThrown);
        });
}

$(document).ready(function() {
    $("#send").click(function () {
        const text = $("#zipcode").val();
        if (!text.trim()) {
            alert("Please enter zipcode");
            return;
        }
        getWeather2(text);
    });
});