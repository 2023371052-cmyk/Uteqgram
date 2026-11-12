var shareImageButton = document.querySelector('#share-image-button');
var createPostArea = document.querySelector('#create-post');
var closeCreatePostModalButton = document.querySelector('#close-create-post-modal-btn');
var sharedMomentsArea = document.querySelector('#shared-moments');

var form = document.querySelector('form'); 
var titleInput = document.querySelector('#title');
var locationInput = document.querySelector('#location');

// Tu URL real de Firebase Realtime Database
var url = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST.json';
var networkDataReceived = false;

function openCreatePostModal() {
  createPostArea.style.transform = 'translateY(0)';
  
  if (typeof deferredPrompt !== 'undefined' && deferredPrompt) {
    deferredPrompt.prompt();

    deferredPrompt.userChoice.then(function(choiceResult) {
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
  cardTitle.style.backgroundPosition = 'center'; // Centra la imagen
  cardTitle.style.height = '180px'; // <--- Altura obligatoria para que se vea el fondo
  cardWrapper.appendChild(cardTitle);
  
  var cardTitleTextElement = document.createElement('h2');
  cardTitleTextElement.style.color = 'white';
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
form.addEventListener('submit', function(event) {
  event.preventDefault();

  if (titleInput.value.trim() === '' || locationInput.value.trim() === '') {
    alert('Por favor ingresa datos válidos');
    return;
  }

  closeCreatePostModal();

  var post = {
    id: new Date().toISOString(),
    title: titleInput.value,
    location: locationInput.value,
    image: 'https://compraperfumesoriginales.com/product-images/image-not-found.jpg'
    // image: 'https://via.placeholder.com/150'
  };

  // Pintar de inmediato en pantalla sin recargar
  createCard(post);

  // Si el navegador está offline, guardamos directo en IndexedDB
  if (!navigator.onLine) {
    console.log('Sin internet detectado al enviar, guardando directamente en IndexedDB...');
    writeData('sync-posts', post).then(function() {
      console.log('Post guardado localmente en sync-posts (Modo Offline)');
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        var data = {message: '¡Tu post se guardó localmente en espera de red!'};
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
  .then(function(res) {
    console.log('¡Post enviado directamente a Firebase!', res);
    var snackbarContainer = document.querySelector('#confirmation-toast');
    if (snackbarContainer) {
      var data = {message: '¡Post publicado con éxito!'};
      snackbarContainer.MaterialSnackbar.showSnackbar(data);
    }
  })
  .catch(function(err) {
    console.log('Error de red, guardando localmente en sync-posts...', err);
    writeData('sync-posts', post).then(function() {
      console.log('⏳ Post guardado localmente por fallo de red');
      if (navigator.onLine) {
        syncPendingPosts();
      }
      var snackbarContainer = document.querySelector('#confirmation-toast');
      if (snackbarContainer) {
        var data = {message: '¡Tu post se guardó localmente en espera de red!'};
        snackbarContainer.MaterialSnackbar.showSnackbar(data);
      }
    });
  });
});

// 4. Sincronizar posts pendientes al recuperar internet con la ruta correcta hacia POST/
function syncPendingPosts() {
  console.log('posts pendientes en IndexedDB...');
  if ('indexedDB' in window && typeof readAllData === 'function') {
    readAllData('sync-posts').then(function(data) {
      if (data && data.length > 0) {
        console.log('Sincronizando posts pendientes con Firebase...', data);
        var syncPromises = data.map(function(dt) {
          // Apuntamos al nodo POST correcto utilizando el ID limpio como llave única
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
          .then(function(res) {
            return res.json();
          })
          .then(function(resData) {
            console.log('Post pendiente sincronizado con éxito!', resData);
            return deleteItemFromData('sync-posts', dt.id);
          });
        });

        Promise.all(syncPromises).then(function() {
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
window.addEventListener('load', function() {
  if (navigator.onLine) {
    syncPendingPosts();
  }
});