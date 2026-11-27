var shareImageButton = document.querySelector('#share-image-button');
var createPostArea = document.querySelector('#create-post');
var closeCreatePostModalButton = document.querySelector('#close-create-post-modal-btn');
var sharedMomentsArea = document.querySelector('#shared-moments');

var form = document.querySelector('form');
var titleInput = document.querySelector('#title');
var locationInput = document.querySelector('#location');

// Elementos físicos de cámara y captura
var videoPlayer = document.querySelector('#player');
var canvasElement = document.querySelector('#canvas');
var captureButton = document.querySelector('#capture-btn');
var imagePicker = document.querySelector('#image-picker');
var imagePickerArea = document.querySelector('#pick-image');
var pictureDataUrl = null;

// Tu URL real de Firebase Realtime Database
var url = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST.json';
var networkDataReceived = false;

function initializeMedia() {
  pictureDataUrl = null;
  if (canvasElement) canvasElement.style.display = 'none';

  if (!('mediaDevices' in navigator)) {
    navigator.mediaDevices = {};
  }

  if (!('getUserMedia' in navigator.mediaDevices)) {
    navigator.mediaDevices.getUserMedia = function (constraints) {
      var getUserMedia = navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
      if (!getUserMedia) {
        return Promise.reject(new Error('getUserMedia no está soportado'));
      }
      return new Promise(function (resolve, reject) {
        getUserMedia.call(navigator, constraints, resolve, reject);
      });
    };
  }

  navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
    .then(function (stream) {
      videoPlayer.srcObject = stream;
      videoPlayer.style.display = 'block';
      if (captureButton) captureButton.style.display = 'inline-block';
      if (imagePickerArea) imagePickerArea.style.display = 'none';
    })
    .catch(function (err) {
      console.log('Cámara no disponible o permiso denegado, usando selector de archivos:', err);
      if (videoPlayer) videoPlayer.style.display = 'none';
      if (captureButton) captureButton.style.display = 'none';
      if (imagePickerArea) imagePickerArea.style.display = 'block';
    });
}

function stopCameraStream() {
  if (videoPlayer && videoPlayer.srcObject) {
    videoPlayer.srcObject.getVideoTracks().forEach(function (track) {
      track.stop();
    });
    videoPlayer.srcObject = null;
  }
}

if (captureButton) {
  captureButton.addEventListener('click', function () {
    canvasElement.style.display = 'block';
    videoPlayer.style.display = 'none';
    captureButton.style.display = 'none';

    var context = canvasElement.getContext('2d');
    var ratio = videoPlayer.videoWidth ? (videoPlayer.videoHeight / videoPlayer.videoWidth) : 0.75;
    context.drawImage(videoPlayer, 0, 0, canvasElement.width, canvasElement.width * ratio);
    stopCameraStream();

    // Comprimimos a JPEG para que viaje ligero hacia Firebase e IndexedDB
    pictureDataUrl = canvasElement.toDataURL('image/jpeg', 0.7);
  });
}

if (imagePicker) {
  imagePicker.addEventListener('change', function (event) {
    var file = event.target.files[0];
    if (!file) return;

    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        canvasElement.style.display = 'block';
        var context = canvasElement.getContext('2d');
        context.drawImage(img, 0, 0, canvasElement.width, canvasElement.height);
        pictureDataUrl = canvasElement.toDataURL('image/jpeg', 0.7);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function openCreatePostModal() {
  createPostArea.style.transform = 'translateY(0)';
  initializeMedia();

  if (typeof deferredPrompt !== 'undefined' && deferredPrompt) {
    deferredPrompt.prompt();

    deferredPrompt.userChoice.then(function (choiceResult) {
      console.log(choiceResult.outcome);

      if (choiceResult.outcome === 'dismissed') {
        console.log('User cancelled installation');
      } else {
        console.log('User added to home screen');
      }
    });
    deferredPrompt = null;
  }
}

function closeCreatePostModal() {
  createPostArea.style.transform = 'translateY(100vh)';
  if (videoPlayer) videoPlayer.style.display = 'none';
  if (imagePickerArea) imagePickerArea.style.display = 'none';
  if (canvasElement) canvasElement.style.display = 'none';
  if (captureButton) captureButton.style.display = 'none';
  stopCameraStream();
}

shareImageButton.addEventListener('click', openCreatePostModal);
closeCreatePostModalButton.addEventListener('click', closeCreatePostModal);

function clearCards() {
  while (sharedMomentsArea.hasChildNodes()) {
    sharedMomentsArea.removeChild(sharedMomentsArea.lastChild);
  }
}

function createCard(data) {
  var cardWrapper = document.createElement('div');
  cardWrapper.className = 'shared-moment-card mdl-card mdl-shadow--2dp';

  var cardTitle = document.createElement('div');
  cardTitle.className = 'mdl-card__title';
  cardTitle.style.backgroundImage = 'url("' + data.image + '")';
  cardTitle.style.backgroundSize = 'cover';
  cardTitle.style.backgroundPosition = 'center';
  cardTitle.style.height = '180px';
  cardWrapper.appendChild(cardTitle);

  var cardTitleTextElement = document.createElement('h2');
  cardTitleTextElement.style.color = 'white';
  cardTitleTextElement.style.textShadow = '1px 1px 4px rgba(0,0,0,0.8)';
  cardTitleTextElement.className = 'mdl-card__title-text';
  cardTitleTextElement.textContent = data.title;
  cardTitle.appendChild(cardTitleTextElement);

  var cardSupportingText = document.createElement('div');
  cardSupportingText.className = 'mdl-card__supporting-text';
  cardSupportingText.textContent = data.location;
  cardSupportingText.style.textAlign = 'center';
  cardWrapper.appendChild(cardSupportingText);

  componentHandler.upgradeElement(cardWrapper);
  sharedMomentsArea.appendChild(cardWrapper);
}

function updateUI(data) {
  clearCards();
  if (!data) return;
  for (var i = 0; i < data.length; i++) {
    createCard(data[i]);
  }
}

function notifyNewPost(title) {
  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    navigator.serviceWorker.ready.then(function (swreg) {
      swreg.showNotification('Nuevo post en UTEQGram', {
        body: 'Se publicó: ' + title,
        icon: '/src/images/main-image-sm.jpg',
        tag: 'new-post-alert'
      });
    });
  }
}

// 1. Obtener datos de la red (Firebase) al cargar la página
fetch(url)
  .then(function (res) {
    return res.json();
  })
  .then(function (data) {
    networkDataReceived = true;
    console.log('From web', data);
    var dataArray = [];
    for (var key in data) {
      dataArray.push(data[key]);
    }
    updateUI(dataArray);
  });

// 2. Obtener datos de IndexedDB si no hay red o está offline
if ('indexedDB' in window && typeof readAllData === 'function') {
  readAllData('posts').then(function (data) {
    if (!networkDataReceived) {
      console.log('From cache (IndexedDB)', data);
      updateUI(data);
    }
  });
}

// 3. Manejo del formulario de envío de publicaciones
form.addEventListener('submit', function (event) {
  event.preventDefault();

  if (titleInput.value.trim() === '' || locationInput.value.trim() === '') {
    alert('Por favor ingresa datos válidos');
    return;
  }

  var finalImage = pictureDataUrl || 'https://compraperfumesoriginales.com/product-images/image-not-found.jpg';
  var postTitle = titleInput.value;
  var postLocation = locationInput.value;

  closeCreatePostModal();

  var post = {
    id: new Date().toISOString(),
    title: postTitle,
    location: postLocation,
    image: finalImage
  };

  titleInput.value = '';
  locationInput.value = '';

  // Pintar de inmediato en pantalla sin recargar
  createCard(post);

  // Si el navegador está offline, guardamos directo en IndexedDB
  if (!navigator.onLine) {
    console.log('Sin internet detectado al enviar, guardando directamente en IndexedDB...');
    writeData('sync-posts', post).then(function () {
      console.log('Post guardado localmente en sync-posts (Modo Offline)');
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        var data = { message: '¡Tu post se guardó localmente en espera de red!' };
        snackbarContainer.MaterialSnackbar.showSnackbar(data);
      }
    });
    return;
  }

  // Si hay internet, intentamos enviar directamente a Firebase
  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(post)
  })
    .then(function (res) {
      console.log('¡Post enviado directamente a Firebase!', res);
      notifyNewPost(post.title);
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        var data = { message: '¡Post publicado con éxito!' };
        snackbarContainer.MaterialSnackbar.showSnackbar(data);
      }
    })
    .catch(function (err) {
      console.log('Error de red, guardando localmente en sync-posts...', err);
      writeData('sync-posts', post).then(function () {
        console.log('Post guardado localmente por fallo de red');
        if (navigator.onLine) {
          syncPendingPosts();
        }
        var snackbarContainer = document.querySelector('#confirmation-toast');
        if (snackbarContainer) {
          var data = { message: '¡Tu post se guardó localmente en espera de red!' };
          snackbarContainer.MaterialSnackbar.showSnackbar(data);
        }
      });
    });
});

// 4. Sincronizar posts pendientes al recuperar internet con la ruta correcta hacia POST/
function syncPendingPosts() {
  console.log('posts pendientes en IndexedDB...');
  if ('indexedDB' in window && typeof readAllData === 'function') {
    readAllData('sync-posts').then(function (data) {
      if (data && data.length > 0) {
        console.log('Sincronizando posts pendientes con Firebase...', data);
        var syncPromises = data.map(function (dt) {
          var cleanId = dt.id.replace(/[:\.]/g, '-');
          var singlePostUrl = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST/' + cleanId + '.json';

          return fetch(singlePostUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              id: dt.id,
              title: dt.title,
              location: dt.location,
              image: dt.image
            })
          })
            .then(function (res) {
              return res.json();
            })
            .then(function (resData) {
              console.log('Post pendiente sincronizado con éxito!', resData);
              return deleteItemFromData('sync-posts', dt.id);
            });
        });

        Promise.all(syncPromises).then(function () {
          console.log('Todos los posts sincronizados. Recargando página para mostrarlos...');
          location.reload();
        });
      } else {
        console.log('No hay posts pendientes profe en IndexedDB.');
      }
    });
  }
}

// Escuchar cuando el navegador recupera la conexión
window.addEventListener('online', syncPendingPosts);
window.addEventListener('load', function () {
  if (navigator.onLine) {
    syncPendingPosts();
  }
});