var URL="https://api.openai.com/v1/chat/completions";
var dfCounter=0;
var errorCounter=0;
var proceessRunCounter=0;
var loadCounter=0;
var loadRunCounter=0;
let networkCounter = 0;
let lastTx = 0;
let lastRx = 0;
let lastTime = Date.now();
getOpenAI();

function getOpenAI(){

	a=$.ajax({
		url: URL,
		method: "POST"
	}).done(function(data) {
		proceessRunCounter++;
		//clear out old data
		$("#processRun").html(proceessRunCounter);
		$("#processes").html("");
		len = data.ps.length;
		for (i=0;i<len;i++) {
			$("#processes").append("<tr><td>" + data.ps[i].user+"</td><td>" + data.ps[i].pid + "</td><td>" + data.ps[i].runTime + "</td><td>"+ data.ps[i].cmd+"</td></tr>");
		}
		setTimeout(getPS,5000);
	}).fail(function(error) {
		$("#logRun").prepend("ps error "+new Date()+"<br>");
		setTimeout(getPS,5000);
	});
}