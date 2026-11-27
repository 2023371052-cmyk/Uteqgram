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
var switchCameraButton = document.querySelector('#switch-camera-btn');
var imagePicker = document.querySelector('#image-picker');
var imagePickerArea = document.querySelector('#pick-image');
var pictureDataUrl = null;
var currentFacingMode = 'environment'; // 'environment' = trasera, 'user' = frontal

// Tu URL real de Firebase Realtime Database
var url = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST.json';
var networkDataReceived = false;

function normalizePostId(rawId) {
  return String(rawId || Date.now()).replace(/[:\.]/g, '-');
}

function stopCameraStream() {
  if (videoPlayer && videoPlayer.srcObject) {
    videoPlayer.srcObject.getVideoTracks().forEach(function (track) {
      track.stop();
    });
    videoPlayer.srcObject = null;
  }
}

function initializeMedia(facingMode) {
  if (facingMode) {
    currentFacingMode = facingMode;
  }

  pictureDataUrl = null;
  if (canvasElement) canvasElement.style.display = 'none';
  stopCameraStream();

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

  navigator.mediaDevices.getUserMedia({ video: { facingMode: currentFacingMode } })
    .then(function (stream) {
      videoPlayer.srcObject = stream;
      videoPlayer.style.display = 'block';
      videoPlayer.style.transform = (currentFacingMode === 'user') ? 'scaleX(-1)' : 'none';

      if (captureButton) captureButton.style.display = 'inline-block';
      if (switchCameraButton) switchCameraButton.style.display = 'inline-block';
      if (imagePickerArea) imagePickerArea.style.display = 'none';
    })
    .catch(function (err) {
      console.log('Cámara no disponible o permiso denegado, usando selector de archivos:', err);
      if (videoPlayer) videoPlayer.style.display = 'none';
      if (captureButton) captureButton.style.display = 'none';
      if (switchCameraButton) switchCameraButton.style.display = 'none';
      if (imagePickerArea) imagePickerArea.style.display = 'block';
    });
}

if (switchCameraButton) {
  switchCameraButton.addEventListener('click', function () {
    var nextMode = (currentFacingMode === 'environment') ? 'user' : 'environment';
    initializeMedia(nextMode);
  });
}

if (captureButton) {
  captureButton.addEventListener('click', function () {
    canvasElement.style.display = 'block';
    videoPlayer.style.display = 'none';
    captureButton.style.display = 'none';
    if (switchCameraButton) switchCameraButton.style.display = 'none';

    var context = canvasElement.getContext('2d');
    var ratio = videoPlayer.videoWidth ? (videoPlayer.videoHeight / videoPlayer.videoWidth) : 0.75;
    var targetHeight = canvasElement.width * ratio;

    context.save();
    if (currentFacingMode === 'user') {
      context.translate(canvasElement.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(videoPlayer, 0, 0, canvasElement.width, targetHeight);
    context.restore();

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
  initializeMedia('environment');
}

function closeCreatePostModal() {
  createPostArea.style.transform = 'translateY(100vh)';
  if (videoPlayer) videoPlayer.style.display = 'none';
  if (imagePickerArea) imagePickerArea.style.display = 'none';
  if (canvasElement) canvasElement.style.display = 'none';
  if (captureButton) captureButton.style.display = 'none';
  if (switchCameraButton) switchCameraButton.style.display = 'none';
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
  var safeId = normalizePostId(data.id);

  var cardWrapper = document.createElement('div');
  cardWrapper.className = 'shared-moment-card mdl-card mdl-shadow--2dp';
  cardWrapper.id = 'post-' + safeId;

  var cardTitle = document.createElement('div');
  cardTitle.className = 'mdl-card__title';
  cardTitle.style.backgroundImage = 'url("' + data.image + '")';
  cardTitle.style.backgroundSize = 'cover';
  cardTitle.style.backgroundPosition = 'center';
  cardTitle.style.height = '180px';
  cardWrapper.appendChild(cardTitle);

  var cardTitleTextElement = document.createElement('h2');
  cardTitleTextElement.style.color = 'white';
  cardTitleTextElement.style.textShadow = '1px 1px 4px rgba(0,0,0,0.85)';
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

function highlightTargetPost() {
  var params = new URLSearchParams(window.location.search);
  var targetId = params.get('postId');
  if (!targetId) return;

  var normalizedTarget = normalizePostId(targetId);
  var targetCard = document.getElementById('post-' + normalizedTarget);

  if (targetCard) {
    targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetCard.style.boxShadow = '0 0 0 4px #3f51b5, 0 12px 24px rgba(63, 81, 181, 0.35)';
    targetCard.style.transform = 'scale(1.015)';

    setTimeout(function () {
      targetCard.style.boxShadow = '';
      targetCard.style.transform = '';
      window.history.replaceState({}, document.title, '/');
    }, 3200);
  }
}

function updateUI(data) {
  clearCards();
  if (!data) return;
  for (var i = 0; i < data.length; i++) {
    createCard(data[i]);
  }
  highlightTargetPost();
}

function notifyPostStatus(optionsConfig) {
  if ('serviceWorker' in navigator && Notification.permission === 'granted') {
    var safeId = normalizePostId(optionsConfig.postId);
    navigator.serviceWorker.ready.then(function (swreg) {
      swreg.showNotification(optionsConfig.title, {
        body: optionsConfig.body,
        icon: '/src/images/icon-192x192.png',
        badge: '/src/images/icon-192x192.png',
        vibrate: [120, 60, 120],
        tag: optionsConfig.tag || ('uteqgram-post-' + safeId),
        renotify: true,
        data: {
          url: '/?postId=' + encodeURIComponent(safeId),
          postId: safeId
        },
        actions: [
          { action: 'view', title: 'Ver publicación' },
          { action: 'close', title: 'Cerrar' }
        ]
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
      if (data[key] && typeof data[key] === 'object') {
        if (!data[key].id) {
          data[key].id = key;
        }
        dataArray.push(data[key]);
      }
    }
    updateUI(dataArray);
  })
  .catch(function (err) {
    console.log('Error al obtener posts de Firebase:', err);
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
  var postTitle = titleInput.value.trim();
  var postLocation = locationInput.value.trim();
  var cleanId = normalizePostId(new Date().toISOString());

  closeCreatePostModal();

  var post = {
    id: cleanId,
    title: postTitle,
    location: postLocation,
    image: finalImage
  };

  titleInput.value = '';
  locationInput.value = '';
  pictureDataUrl = null;

  // Pintar de inmediato en pantalla sin recargar
  createCard(post);

  // Si el navegador está offline, guardamos directo en IndexedDB
  if (!navigator.onLine) {
    console.log('Sin internet detectado al enviar, guardando directamente en IndexedDB...');
    writeData('sync-posts', post).then(function () {
      console.log('Post guardado localmente en sync-posts (Modo Offline)');
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        snackbarContainer.MaterialSnackbar.showSnackbar({
          message: '¡Tu post se guardó localmente en espera de red!'
        });
      }
    });
    return;
  }

  // Si hay internet, guardamos en /POST/<cleanId>.json para mantener ID limpio y sincronizado
  var singlePostUrl = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST/' + cleanId + '.json';

  fetch(singlePostUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(post)
  })
    .then(function (res) {
      if (!res.ok) {
        throw new Error('Error al guardar en Firebase: ' + res.status);
      }
      return res.json();
    })
    .then(function () {
      console.log('¡Post enviado directamente a Firebase!');
      notifyPostStatus({
        title: 'UTEQGram · ¡Post publicado!',
        body: '"' + post.title + '" en ' + post.location + ' ya está visible.',
        postId: post.id,
        tag: 'new-post-' + post.id
      });
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        snackbarContainer.MaterialSnackbar.showSnackbar({
          message: '¡Post publicado con éxito!'
        });
      }
    })
    .catch(function (err) {
      console.log('Error de red, guardando localmente en sync-posts...', err);
      writeData('sync-posts', post).then(function () {
        console.log('Post guardado localmente por fallo de red');
        var snackbarContainer = document.querySelector('#confirmation-toast');
        if (snackbarContainer) {
          snackbarContainer.MaterialSnackbar.showSnackbar({
            message: '¡Tu post se guardó localmente en espera de red!'
          });
        }
      });
    });
});

// 4. Sincronizar posts pendientes al recuperar internet con la ruta correcta hacia POST/
function syncPendingPosts() {
  if (!navigator.onLine) {
    return;
  }

  console.log('Revisando posts pendientes en IndexedDB...');
  if ('indexedDB' in window && typeof readAllData === 'function') {
    readAllData('sync-posts').then(function (data) {
      if (data && data.length > 0) {
        console.log('Sincronizando posts pendientes con Firebase...', data);
        var syncedItems = [];

        var syncPromises = data.map(function (dt) {
          var cleanId = normalizePostId(dt.id);
          var singlePostUrl = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST/' + cleanId + '.json';

          return fetch(singlePostUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            },
            body: JSON.stringify({
              id: cleanId,
              title: dt.title,
              location: dt.location,
              image: dt.image
            })
          })
            .then(function (res) {
              if (!res.ok) {
                throw new Error('Error al sincronizar post: ' + res.status);
              }
              return res.json();
            })
            .then(function (resData) {
              console.log('Post pendiente sincronizado con éxito!', resData);
              syncedItems.push({
                id: cleanId,
                title: dt.title,
                location: dt.location
              });
              return deleteItemFromData('sync-posts', dt.id);
            })
            .catch(function (err) {
              console.log('No se pudo sincronizar aún el post ' + cleanId + ':', err);
            });
        });

        Promise.all(syncPromises).then(function () {
          if (syncedItems.length > 0) {
            var lastPost = syncedItems[syncedItems.length - 1];
            notifyPostStatus({
              title: 'UTEQGram · ¡Ya se subió tu post!',
              body: '"' + lastPost.title + '" ya se sincronizó y está en línea.',
              postId: lastPost.id,
              tag: 'sync-post-' + lastPost.id
            });
            console.log('Posts sincronizados. Recargando página para mostrarlos...');
            setTimeout(function () {
              location.reload();
            }, 600);
          }
        });
      } else {
        console.log('No hay posts pendientes en IndexedDB.');
      }
    });
  }
}

// Escuchar cuando el navegador recupera la conexión
window.addEventListener('online', syncPendingPosts);
window.addEventListener('load', function () {
  highlightTargetPost();
  if (navigator.onLine) {
    syncPendingPosts();
  }
});