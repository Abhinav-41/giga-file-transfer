// ==========================================
// GigaDrop - P2P File Transfer Application
// ==========================================

// Global variables
var call;
var mypeerid;
var conn;
var peer = new Peer();

// Initialize Peer when connection opens
peer.on('open', function(id) {
  console.log('My peer ID is: ' + id);
  ManageOnlineOffline(id);
  $('#mypeerid').html(id)
  mypeerid = id;
  $('.after').show();
});

// Manage online/offline status with Firebase
function ManageOnlineOffline(peer_id) {
  // Wait for database to be available
  if (typeof window.database === 'undefined') {
    console.error('Database not initialized yet. Retrying...');
    setTimeout(() => ManageOnlineOffline(peer_id), 1000);
    return;
  }
  
  var roomsRef = window.database.ref('users/rooms/' + room_id + '/users/' + peer_id);
  var connectedRef = window.database.ref('.info/connected');
  
  connectedRef.on('value', (snap) => {
    if (snap.val() === true) {
      console.log('Connected to Firebase');
      var con = roomsRef.push();
      // When I disconnect, remove this device
      con.onDisconnect().remove();
      // Add this device to my connections list
      con.set(true);
    }
  });
}

// Polyfills for older browsers
navigator.getUserMedia = navigator.getUserMedia ||
                        navigator.webkitGetUserMedia ||
                        navigator.mozGetUserMedia;

// Call button click handler
$('#callBtn').click(function() {
  var input_peerid = $('#input_peerid').val();
  connectPeer(input_peerid);
})

function connectPeer(peer_id) {
  console.log("connecting peer: " + peer_id);
  conn = peer.connect(peer_id, {reliable: true});
  conn.on('open', function() {
    // Receive messages
    conn.on('data', function(data) {
      console.log('Received', data);
    });
    console.log("serialization:", conn.serialization)
  });
}

peer.on('connection', function(conn) {
  console.log("incoming connection")
  
  conn.on('data', function(data) {
    if(data.type == "progress_info") {
      console.log("Sent Data feedback", data)
      if(data.msg == 100) {
        $('.drop-area').show();
        $('.stats-area').hide();
      }
      $('#progress').html(data.msg + "%")
      $('#speed').html(data.speed + "")
      $('.progress-bar-fill').attr('style', 'width:' + data.msg + '%');
    }
    
    if(data.file_name) {
      handleData(data)
      $('#filename-text').html(data.file_name)
    }
  });
});

function sendMsg(msg) {
  console.log('[sending]', msg);
  conn.send(msg);
}

// File transfer configuration
var chunkLength = 1000 * 6000;
var file_size, file_name;
var fileQueue = []; // Queue to handle multiple files

$('#sendFileBtn').click(function() {
  const files = document.getElementById('fileinput').files;
  
  if (files && files.length > 0) {
    // Add all files to the queue
    fileQueue = Array.from(files);
    console.log('Files queued:', fileQueue.length);
    
    // Start sending the first file
    if (fileQueue.length > 0) {
      sendNextFile();
    }
  } else {
    alert('No files selected');
  }
})

function sendNextFile() {
  if (fileQueue.length === 0) {
    console.log('All files sent!');
    return;
  }
  
  const file = fileQueue.shift(); // Get and remove first file from queue
  file_name = file.name;
  file_size = file.size;
  console.log('Sending file:', file_name);
  sliceandsend(file);
}

function sliceandsend(file) {
  var fileSize = file.size;
  var name = file.name;
  var mime = file.type;
  var chunkSize = 64 * 1024; // bytes
  var offset = 0;
  var sendProgress = 0;

  function readchunk(first) {
    var data = {}; // data object to transmit over data channel
    data.file_name = file_name;
    data.file_size = file_size;
    
    var r = new FileReader();
    var blob = file.slice(offset, chunkSize + offset);
    
    r.onload = function(evt) {
      if (!evt.target.error) {
        offset += chunkSize;
        
        $('#filetransfer-text').html("Uploading")
        $('.drop-area').hide();
        $('.stats-area').show();
        $('#filename-text').html(file_name)

        if (offset >= fileSize) {
          data.message = evt.target.result;
          data.last = true;
          data.mime = mime;
          conn.send(data);
          console.log("Done reading file " + name + " " + mime);
          
          // Send next file from queue after a short delay
          setTimeout(function() {
            if (fileQueue.length > 0) {
              console.log('Starting next file...');
              sendNextFile();
            }
          }, 500);
          
          return;
        } else {      
          data.message = evt.target.result;
          data.last = false; 
          data.mime = mime;
          conn.send(data);
        }               
      } else {
        console.log("Read error: " + evt.target.error);
        return; 
      }
      readchunk();
    };
    r.readAsArrayBuffer(blob);
  }
  
  readchunk(Math.ceil(fileSize / chunkSize));
}

// File receive handling
var receivedSize = 0;
var recProgress = 0;
var arrayToStoreChunks = [];
var counterBytes = 0;

function handleData(data) {
  $('#filetransfer-text').html("Downloading")
  $('.drop-area').hide();
  $('.stats-area').show();

  receivedSize += data.message.byteLength;
  counterBytes = counterBytes + receivedSize;
  recProgress = (receivedSize / data.file_size) * 100;
  recProgress = parseFloat(recProgress + "").toFixed(2)

  if (!data.last) {
    $('#progress').html(recProgress + "%")
    $('.progress-bar-fill').attr('style', 'width:' + recProgress + '%');
  }

  arrayToStoreChunks.push(data.message); // pushing chunks in array

  if(recProgress > 0) {
    var speed = formatBytes(counterBytes / 1000, 2) + "/s";
    var sdata = {};
    sdata.type = "progress_info";
    sdata.msg = recProgress; 
    sdata.speed = speed;
    console.log("trying to send", sdata)
    sendMsg(sdata)
  }
  
  if (data.last) {
    setTimeout(function() {
      $('#progress').html(100 + "%")
      $('.progress-bar-fill').attr('style', 'width:' + 100 + '%');
    },100)

    setTimeout(function() {
      $('.drop-area').show();
      $('.stats-area').hide();
      
      var speed = 0
      var sdata = {};
      sdata.type = "progress_info";
      sdata.msg = 100; 
      sdata.speed = 0;
      console.log("trying to send", sdata)
      sendMsg(sdata)
    },500)
    
    const received = new Blob(arrayToStoreChunks);
    downloadBuffer(URL.createObjectURL(received), data.file_name, data.file_size, data.mime);
    arrayToStoreChunks = []; // resetting array
    recProgress = 0;
    receivedSize = 0;
  }
}

function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Speed monitoring
var totalBytesSpeed = 0;
var i = 0;

setInterval(function() {
  console.log(formatBytes(counterBytes / 100, 2) + "/s")
  if(i % 10 == 0) {
    $('#speed').html(formatBytes(counterBytes / 1000, 2) + "/s")
  }
  if(counterBytes / 1000 > 0) {
    totalBytesSpeed += counterBytes / 1000;
    $('.speedlogs').html(formatBytes(counterBytes / 1000, 2) + "/s<br>")
  } 
  counterBytes = 0;
  i++;
}, 100)

function downloadBuffer(fileUrl, fileName, fileSize, mime) {
  const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);
  const fileSizeKB = (fileSize / 1024).toFixed(2);
  const displaySize = fileSize > 1024 * 1024 ? fileSizeMB + ' MB' : fileSizeKB + ' KB';
  
  const timestamp = new Date().toLocaleTimeString();
  $('#msglist').append(
    '<a download="' + fileName + '" href="' + fileUrl + '" title="Click to download">' + 
    fileName + ' (' + displaySize + ')' + 
    '<br><small style="color: #00d4ff;">' + timestamp + '</small>' + 
    '</a>'
  );
}

function saveToDisk(fileUrl, fileName, fileSize, mime) {
  console.log("FINAL FILE:", new Array(fileUrl))
  console.log("Generating download URL")
  
  const fileSizeMB = (fileSize / (1024 * 1024)).toFixed(2);
  const fileSizeKB = (fileSize / 1024).toFixed(2);
  const displaySize = fileSize > 1024 * 1024 ? fileSizeMB + ' MB' : fileSizeKB + ' KB';
  
  const timestamp = new Date().toLocaleTimeString();
  $('#msglist').append(
    '<a download="' + fileName + '" href="' + fileUrl + '" title="Click to download">' + 
    fileName + ' (' + displaySize + ')' + 
    '<br><small style="color: #00d4ff;">' + timestamp + '</small>' + 
    '</a>'
  );
  
  var save = document.createElement('a');
  save.href = fileUrl;
  save.target = '_blank';
  save.download = fileName || fileUrl;
  var event = document.createEvent('Event');
  event.initEvent('click', true, true);
  save.dispatchEvent(event);
  (window.URL || window.webkitURL).revokeObjectURL(save.href);
}

// Base64 encoding utility (for legacy support)
function encode(input) {
  var keyStr = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  var output = "";
  var chr1, chr2, chr3, enc1, enc2, enc3, enc4;
  var i = 0;

  while (i < input.length) {
    chr1 = input[i++];
    chr2 = i < input.length ? input[i++] : Number.NaN;
    chr3 = i < input.length ? input[i++] : Number.NaN;

    enc1 = chr1 >> 2;
    enc2 = ((chr1 & 3) << 4) | (chr2 >> 4);
    enc3 = ((chr2 & 15) << 2) | (chr3 >> 6);
    enc4 = chr3 & 63;

    if (isNaN(chr2)) {
      enc3 = enc4 = 64;
    } else if (isNaN(chr3)) {
      enc4 = 64;
    }
    output += keyStr.charAt(enc1) + keyStr.charAt(enc2) +
             keyStr.charAt(enc3) + keyStr.charAt(enc4);
  }
  return output;
}

// Utility function (already defined in HTML but included here for completeness)
function getParameterByName(name, url = window.location.href) {
  name = name.replace(/[\[\]]/g, '\\$&');
  var regex = new RegExp('[?&]' + name + '(=([^&#]*)|&|#|$)'),
      results = regex.exec(url);
  if (!results) return null;
  if (!results[2]) return '';
  return decodeURIComponent(results[2].replace(/\+/g, ' '));
}
