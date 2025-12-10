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
        model: "gpt-5",
        input: [
            { role: "user", content: "Here will be json and give out a 5 sentence summary of the weekly forcast from the information from the json"+JSON.stringify(weather1Prompt) + "Here is more json and information about the same place "+ JSON.stringify(weather2Prompt)}//weatherPrompt }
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
            openAIoutput = x.output[1].content[0].text;
            console.log("OpenAI test output:", openAIoutput);
            $("#aiResponse").append(`
                <p>${openAIoutput}<p>
            `);
            addToDatabase();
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

        const temperature = Math.round(data.main.temp - 273.15);
        const feelsLike = Math.round(data.main.feels_like -273.15);
        const humidity = data.main.humidity;
        const windSpeed = Math.round(data.wind.speed * 3.6);
        const tempMin = Math.round(data.main.temp_min - 273.15);
        const tempMax = Math.round(data.main.temp_max - 273.15);
        const city = data.name;
        const description = data.weather[0].description;
        const iconUrl = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;

        $("#current-weather").html(`
            <div class ="current-weather-card">
            <h2> ${city}</h2>
            <img src="${iconUrl}" alt="${description}" width="100" >
            <div class="current-temp">${temperature}°C</div>
            <p class = "description">${description}</p>
 
        <div class="weather-details">
            <div class="detail-item">
                <div class ="label"> Feels like </div>
                <div class="value">${feelsLike}°C</div>
            </div>

            <div class = "detail-item">
                <div class="label"> Daily High / Low </div>
                <div class="value">${tempMax}°C / ${tempMin}°C</div>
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
    .fail(function(errorThrown){
            console.error("Weather request failed:", errorThrown);
            alert("Invalid Zipcode. Please try again.");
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
        const temperatures = [];
        const seenDates = [];
        const icons = []; 

        data.list.forEach(item => {
            const date = item.dt_txt.substring(0, 10);

            if (!seenDates.includes(date)) { 
                seenDates.push(date);
                descriptions.push(item.weather[0].description);
                icons.push(item.weather[0].icon);
                temperatures.push(Math.round(item.main.temp - 273.15));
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
                    <div class="temperature">${temperatures[i]}°C</div>
                    <p class="description">${descriptions[i]}</p>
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


    $("unit-toggle").click(function(){
        if(weatherData.unit === 'C'){
            weatherData.unit = 'F';
            $(this).text('Switch to °C km/h');
        }else{
            weatherData.unit = 'C';
            $(this).text('Switch to °F / mph')
        }

        displayCurrentWeather(weatherData.current);
        displayForecast(weatherData.forecast);
    })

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