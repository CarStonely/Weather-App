<?php
ini_set('display_errors', 0);
error_reporting(E_ALL);
ini_set('log_errors', 1);
class final_rest
{

/**
 * @api  /api/v1/setTemp/
 * @apiName setTemp
 * @apiDescription Add remote temperature measurement
 *
 * @apiParam {string} location
 * @apiParam {String} sensor
 * @apiParam {double} value
 *
 * @apiSuccess {Integer} status
 * @apiSuccess {string} message
 *
 * @apiSuccessExample Success-Response:
 *     HTTP/1.1 200 OK
 *     { 
 *              "status":0,
 *              "message": ""
 *     }
 *
 * @apiError Invalid data types
 *
 * @apiErrorExample Error-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":1,
 *              "message":"Error Message"
 *     }
 *
 */
	public static function setTemp ($location, $sensor, $value)

	{
		if (!is_numeric($value)) {
			$retData["status"]=1;
			$retData["message"]="'$value' is not numeric";
		}
		else {
			try {
				EXEC_SQL("insert into temperature (location, sensor, value, date) values (?,?,?,CURRENT_TIMESTAMP)",$location, $sensor, $value);
				$retData["status"]=0;
				$retData["message"]="insert of '$value' for location: '$location' and sensor '$sensor' accepted";
			}
			catch  (Exception $e) {
				$retData["status"]=1;
				$retData["message"]=$e->getMessage();
			}
		}

		return json_encode ($retData);
	}


/**
 * @api  /api/v1/getLevel/
 * @apiName getLevel
 * @apiDescription Return all level data from database
 *
 * @apiSuccess {Integer} status
 * @apiSuccess {string} message
 *
 * @apiSuccessExample Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":0,
 *              "message": ""
 *              "result": [
 *                { 
 *                  levelID: 1,
 *                  description: "",
 *                  prompt: ""
 *              ]
 *     }
 *
 * @apiError Invalid data types
 *
 * @apiErrorExample Error-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":1,
 *              "message":"Error Message"
 *     }
 *
 */
  public static function getLevel () {
		$retData = ['status' => 0, 'message' => 'Method not implemented'];
		return json_encode ($retData);
  }

/**
 * @api  /api/v1/addLog/
 * @apiName addLog
 * @apiDescription Add record to logfile
 *
 * @apiParam {string} level
 * @apiParam {String} systemPrompt
 * @apiParam {String} userPrompt
 * @apiParam {string} chatResponse
 * @apiParam {Integer} inputTokens
 * @apiParam {Integer} outputTokens
 *
 * @apiSuccess {Integer} status
 * @apiSuccess {string} message
 *
 * @apiSuccessExample Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":0,
 *              "message": ""
 *     }
 *
 * @apiError Invalid data types
 *
 * @apiErrorExample Error-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":1,
 *              "message":"Error Message"
 *     }
 *
 */
	public static function addLog ($request, $weather1, $weather2, $openai) {
		// Input validation: limit field lengths to prevent DB bloat
		if (strlen($request) > 100 || strlen($weather1) > 5000 || 
		    strlen($weather2) > 5000 || strlen($openai) > 10000) {
			$retData["status"]=1;
			$retData["message"]="Input data too long";
			return json_encode($retData);
		}
		
		try {
            EXEC_SQL("insert into transactions (request, weather1, weather2, openai) values (?,?,?,?)", $request, $weather1, $weather2, $openai);
			$retData["status"]=0;
            $retData["message"]="Log entry inserted successfully";
		}
		catch  (Exception $e) {
			$retData["status"]=1;
			$retData["message"]=$e->getMessage();
		}

		return json_encode ($retData);
  	}
  

/**
 * @api  /api/v1/getLog/
 * @apiName getLog
 * @apiDescription Retrieve Log Records
 *
 * @apiParam {string} date
 * @apiParam {String} numRecords
 *
 * @apiSuccess {Integer} status
 * @apiSuccess {string} message
 *
 * @apiSuccessExample Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":0,
 *              "message": ""
 *              "result": [
 *                { 
 *                  timeStamp: "YYYY-MM-DD HH:MM:SS",
 *                  level: "",
 *                  systemPrompt: "",
 *                  userPrompt: "",
 *                  chatResponse: "",
 *                  inputTokens: 0,
 *                  outputTokens: 0
 *              ]
 *     }
 *
 * @apiError Invalid data types
 *
 * @apiErrorExample Error-Response:
 *     HTTP/1.1 200 OK
 *     {
 *              "status":1,
 *              "message":"Error Message"
 *     }
 *
 */
  public static function getAllLogs () {
		try {
			$retData["result"]=GET_SQL("select * from transactions order by logid desc");
			$retData["status"]=0;
            $retData["message"]="Grabbed log records successfully";
		}
		catch  (Exception $e) {
			$retData["status"]=1;
			$retData["message"]=$e->getMessage();
		}

		return json_encode ($retData);
  }
  public static function getLogs ($numRecords) {
		try {
      		// SQLite doesn't support LIMIT with placeholders, so sanitize manually
      		$numRecords = (int)$numRecords; // Cast to integer for safety
      		$retData["result"]=GET_SQL("select * from transactions order by logid desc LIMIT $numRecords");
			$retData["status"]=0;
      		$retData["message"]="Retrieved last " . $numRecords . " log records successfully";
		}
		catch  (Exception $e) {
			$retData["status"]=1;
			$retData["message"]=$e->getMessage();
		}

		return json_encode ($retData);
  }

  public static function getLogByDate ($date) {
    try {
      $retData["result"]=GET_SQL("select * from transactions where date(timestamp) = ? order by timestamp desc", $date);
      $retData["status"]=0;
      $retData["message"]="Log records for " . $date . " retrieved successfully";
    }
    catch (Exception $e) {
      $retData["status"]=1;
      $retData["message"]=$e->getMessage();
    }
    return json_encode($retData);
  }
  
	public static function getLogsByZipcode ($request) {
		try {
		$retData["result"]=GET_SQL("select * from transactions where request = ?", $request);
		$retData["status"] = 0;
		$retData["message"] = "Log record retrieved";
		} catch (Exception $e) {
		$retData["status"] = 1;
		$retData["message"] = $e->getMessage();
		}
		return json_encode($retData);
	}
}

