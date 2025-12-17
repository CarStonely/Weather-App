<?php
// Production: errors logged, not displayed
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', '/tmp/php_errors.log'); 
/*
   scott campbell
   Kurt Johnson
   display temps
 */
// Load database config from environment
$envFile = __DIR__ . '/.env.php';
if (file_exists($envFile)) {
    $config = require $envFile;
    $DBSTRING = $config['DATABASE_PATH'] ?? 'sqlite:cse383.db';
} else {
    $DBSTRING = "sqlite:cse383.db";
}
include "sql.inc";
include "final.class.php";

// Restrict CORS to same origin (more secure than wildcard)
$allowedOrigin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
if ($allowedOrigin && (strpos($allowedOrigin, 'localhost') !== false || strpos($allowedOrigin, '127.0.0.1') !== false)) {
    header("Access-Control-Allow-Origin: " . $allowedOrigin);
    header("Access-Control-Allow-Credentials: true");
}
header ("Access-Control-Allow-Methods: GET,POST,OPTIONS");
header ("content-type: application/json");
header ("Access-Control-Allow-Headers: Content-Type");

// Add Content Security Policy
header("Content-Security-Policy: default-src 'self'; script-src 'self' https://cdn.jsdelivr.net https://code.jquery.com 'unsafe-inline'; style-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'; img-src 'self' https://openweathermap.org data:; connect-src 'self' https://api.openweathermap.org;");

require_once "RestServer.php";
// phpinfo();

// Kurt Johnson
// with linux function code by Scott Campbell


// $method=$_REQUEST["method"];
// example request: http://path/to/resource/rest/api/vi/sayHello?&name=World
//
//
// example request: http://path/final.php/sayHello?&name=World
// method="sayHello"
$method=str_replace("/","",$_SERVER["PATH_INFO"]);
$METHOD=$method;

$rest = new RestServer (new final_rest(),$method);
$rest->handle ();
