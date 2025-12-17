var apiProxyURL="api-proxy.php";
var weather1URL="https://api.open-meteo.com/v1/forecast"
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
let weather1Prompt = '';
let weather2Prompt = '';
let openAIoutput = '';
let zipcode = 0;

var weatherData ={
    current: null,
    forecast: null,
    unit: 'C'
};

function celciusToFarenheit(c){
    return (c * 9/5) + 32;
}

function kmhToMph(kmh ){
   return kmh * 0.621371
}

function getOpenAI(weather1Prompt, weather2Prompt) {
    const openaiAnswer = {
        model: "gpt-4",
        messages: [
            { role: "user", content: "Here will be json and give out a 5 sentence summary of the weekly forcast from the information from the json"+JSON.stringify(weather1Prompt) + "Here is more json and information about the same place "+ JSON.stringify(weather2Prompt)}//weatherPrompt }
        ],
    };
    a=$.ajax({
        url: apiProxyURL,
        method: "POST",
        contentType: "application/json",
        dataType: "json",
    data: JSON.stringify({
        service: "openai",
        data: openaiAnswer
    })
    }).done(function(x){  
            openAIoutput = x.choices[0].message.content;
            console.log("OpenAI test output:", openAIoutput);
            $("#aiResponse").html(`
                <div class="ai-summary-card">
                <h3> AI Weather Summary</h3>
                <p>${openAIoutput}</p>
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
    if (!/^\d{5}$/.test(zipcode)) {
        console.error("Invalid zipcode format. Must be 5 digits.");
        alert("Please enter a valid 5-digit US zipcode.");
        return;
    }
    
    $.ajax({
        url: apiProxyURL,
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            service: "weather",
            zipcode: zipcode,
            apiType: "current"
        }),
        dataType: "json"
    })
    .done(function(data) {   
        console.log('Weather API Response:', data);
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
            <h2> ${city}</h2>
            <img src="${iconUrl}" alt="${description}" width="100" >
            <div class="current-temp">${temperature}°F</div>
            <p class = "description">${description}</p>
 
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
                <div class="value">${windSpeed} km/h</div>
            </div>
        </div>
    </div>

        `)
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
function getForecast(lat, lon) {
    $.ajax({
        url: apiProxyURL,
        method: "POST",
        contentType: "application/json",
        data: JSON.stringify({
            service: "weather",
            zipcode: lat + "," + lon,
            apiType: "forecast"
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
                    <img src="${iconUrl}" alt="${descriptions[i]}" width="80" height="80">
                    <div class="temperature">${temperatures[i]}°F</div>
                    <p class="description">${descriptions[i]}</p>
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
        url: weather1URL,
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
        data: {
            request: zipcode,
            weather1: weather1Prompt,
            weather2: weather2Prompt,
            openai: openAIoutput
        }
    })
    .done(function(data) {
        console.log("Log added to database");
    }).fail(function(errorThrown) {
        console.error("Failed to add log to database:", errorThrown);
    });

}

function fetchLogs() {
    $.ajax({
        url: "/final.php/getalllogs",
        method: "GET"
    })
    .done(function(data) {
        if (data.length != 0)  {
            $("#logTable").empty();
            for(let i = 0; i < data.result.length; i++) {
                console.log("Log entry:", data[i]);
                 $("#logTable").append(`
                    <tr>
                        <td>${data.result[i].timestamp || ""}</td>
                        <td>${data.result[i].request || ""}</td>
                        <td>${data.result[i].weather1 || ""}</td>
                        <td>${data.result[i].weather2 || ""}</td>
                        <td>${data.result[i].openai || ""}</td>
                    </tr>
                `);
            }
        } else {
            console.log("No logs found");
        }
    })
    .fail(function(errorThrown) {
        console.error("Failed to fetch logs:", errorThrown);
    });
}

function fetchZipLogs(zip) {
    $.ajax({
        url: "/final.php/getlogsbyzipcode",
        method: "GET",
        data: { request: zip }
    })
    .done(function(data) {
        if (data.length != 0)  {
            $("#logTable").empty();
            for(let i = 0; i < data.result.length; i++) {
                 $("#logTable").append(`
                    <tr>
                        <td>${data.result[i].timestamp || ""}</td>
                        <td>${data.result[i].request || ""}</td>
                        <td>${data.result[i].weather1 || ""}</td>
                        <td>${data.result[i].weather2 || ""}</td>
                        <td>${data.result[i].openai || ""}</td>
                    </tr>
                `);
            }
        } else {
            console.log("No logs found");
        }
    })
    .fail(function(errorThrown) {
        console.error("Failed to fetch logs:", errorThrown);
    });
}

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


    $("#populateTable").click(function () {
        fetchLogs();
    });

    $("#filterByZip").click(function () {
        const zip = $("#zipcodeInput").val();
        if (!zip) {
            alert("Please enter a zipcode.");
            return;
        }
        fetchZipLogs(zip);
    });
});