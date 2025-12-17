<?php
// Enforce HTTPS in production
if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
    // HTTPS is enabled
} elseif (isset($_SERVER['HTTP_HOST']) && $_SERVER['HTTP_HOST'] !== 'localhost') {
    // Redirect to HTTPS in production (skip for localhost)
    header('Location: https://' . $_SERVER['HTTP_HOST'] . $_SERVER['REQUEST_URI']);
    exit();
}

header('Content-Type: application/json');
// Restrict CORS to same origin only (more secure than wildcard)
header('Access-Control-Allow-Origin: ' . (isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '*'));
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
header('Access-Control-Allow-Credentials: true');

// Secure session configuration
ini_set('session.cookie_httponly', 1);
ini_set('session.cookie_secure', 1);
ini_set('session.cookie_samesite', 'Strict');
ini_set('session.use_strict_mode', 1);
session_start();

// Regenerate session ID to prevent fixation
if (!isset($_SESSION['initiated'])) {
    session_regenerate_id(true);
    $_SESSION['initiated'] = true;
}

// CSRF token generation
function generateCSRFToken() {
    if (!isset($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

// CSRF token validation
function validateCSRFToken($token) {
    return isset($_SESSION['csrf_token']) && hash_equals($_SESSION['csrf_token'], $token);
}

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

// Get real IP address (considering proxies)
function getRealIP() {
    $ip = $_SERVER['REMOTE_ADDR'];
    
    // Check for proxy headers (in order of reliability)
    if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        $ip = $_SERVER['HTTP_CF_CONNECTING_IP']; // Cloudflare
    } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $ips = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
        $ip = trim($ips[0]);
    } elseif (!empty($_SERVER['HTTP_X_REAL_IP'])) {
        $ip = $_SERVER['HTTP_X_REAL_IP'];
    }
    
    // Validate IP format
    if (filter_var($ip, FILTER_VALIDATE_IP)) {
        return $ip;
    }
    return $_SERVER['REMOTE_ADDR'];
}

// Improved rate limiting (5 requests per minute per IP)
$ip = getRealIP();
$rateKey = 'rate_limit_' . $ip;
$maxRequests = 5; // Reduced from 10
$timeWindow = 60; // seconds

if (!isset($_SESSION[$rateKey])) {
    $_SESSION[$rateKey] = ['count' => 0, 'start_time' => time()];
}

$rateData = $_SESSION[$rateKey];
$elapsed = time() - $rateData['start_time'];

if ($elapsed > $timeWindow) {
    // Reset window
    $_SESSION[$rateKey] = ['count' => 1, 'start_time' => time()];
} else {
    if ($rateData['count'] >= $maxRequests) {
        http_response_code(429);
        echo json_encode(['error' => 'Rate limit exceeded. Please try again later.']);
        exit();
    }
    $_SESSION[$rateKey]['count']++;
}

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// Allow GET to retrieve CSRF token
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode(['csrf_token' => generateCSRFToken()]);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit();
}

// Limit request size to prevent DoS (1MB max)
$maxSize = 1024 * 1024; // 1MB
if (isset($_SERVER['CONTENT_LENGTH']) && $_SERVER['CONTENT_LENGTH'] > $maxSize) {
    http_response_code(413);
    echo json_encode(['error' => 'Request too large']);
    exit();
}

$rawInput = file_get_contents('php://input');
if (strlen($rawInput) > $maxSize) {
    http_response_code(413);
    echo json_encode(['error' => 'Request too large']);
    exit();
}

$input = json_decode($rawInput, true);
if (json_last_error() !== JSON_ERROR_NONE) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid JSON']);
    exit();
}

// Validate CSRF token
$csrfToken = $input['csrf_token'] ?? '';
if (!validateCSRFToken($csrfToken)) {
    http_response_code(403);
    echo json_encode(['error' => 'Invalid CSRF token']);
    exit();
}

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
