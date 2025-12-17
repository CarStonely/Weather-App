<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

// Load environment variables from .env.php file
$envFile = __DIR__ . '/.env.php';
if (!file_exists($envFile)) {
    http_response_code(500);
    echo json_encode(['error' => 'Configuration file missing. Copy .env.template to html/.env.php and add your API keys.']);
    exit();
}

$config = require $envFile;
$OPENAI_API_KEY = $config['OPENAI_API_KEY'] ?? '';
$OPENWEATHER_API_KEY = $config['OPENWEATHER_API_KEY'] ?? '';

if (empty($OPENAI_API_KEY) || empty($OPENWEATHER_API_KEY)) {
    http_response_code(500);
    echo json_encode(['error' => 'API keys not configured in .env.php']);
    exit();
}

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit();
}

$input = json_decode(file_get_contents('php://input'), true);
$service = $input['service'] ?? '';

switch ($service) {
    case 'openai':
        $requestBody = $input['data'] ?? [];
        
        $ch = curl_init('https://api.openai.com/v1/chat/completions');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($requestBody));
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $OPENAI_API_KEY
        ]);
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        // curl_close($ch); // Removed - deprecated in PHP 8.5, automatic cleanup
        
        http_response_code($httpCode);
        echo $response;
        break;
        
    case 'weather':
        $zipcode = $input['zipcode'] ?? '';
        $apiType = $input['apiType'] ?? 'current'; // 'current' or 'forecast'
        
        if (empty($zipcode)) {
            http_response_code(400);
            echo json_encode(['error' => 'Zipcode is required']);
            exit();
        }
        
        // Check if it's lat,lon format (for forecast) or zipcode
        if (strpos($zipcode, ',') !== false) {
            list($lat, $lon) = explode(',', $zipcode);
            if ($apiType === 'forecast') {
                $url = "https://api.openweathermap.org/data/2.5/forecast?lat={$lat}&lon={$lon}&appid={$OPENWEATHER_API_KEY}&units=imperial";
            } else {
                $url = "https://api.openweathermap.org/data/2.5/weather?lat={$lat}&lon={$lon}&appid={$OPENWEATHER_API_KEY}&units=imperial";
            }
        } else {
            if ($apiType === 'forecast') {
                $url = "https://api.openweathermap.org/data/2.5/forecast?zip={$zipcode},us&appid={$OPENWEATHER_API_KEY}&units=imperial";
            } else {
                $url = "https://api.openweathermap.org/data/2.5/weather?zip={$zipcode},us&appid={$OPENWEATHER_API_KEY}&units=imperial";
            }
        }
        
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        // curl_close($ch); // Removed - deprecated in PHP 8.5, automatic cleanup
        
        http_response_code($httpCode);
        echo $response;
        break;
        
    default:
        http_response_code(400);
        echo json_encode(['error' => 'Invalid service']);
        break;
}
?>
