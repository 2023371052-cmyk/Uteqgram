importScripts('/src/js/idb.js');
importScripts('/src/js/utility.js');

var CACHE_STATIC_NAME = 'static-v7';
var CACHE_DYNAMIC_NAME = 'dynamic-v6';
var STATIC_FILES = [
  '/',
  '/index.html',      
  '/offline.html',
  '/src/css/app.css',
  '/src/css/feed.css',
  '/src/js/app.js',
  '/src/js/feed.js',
  'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.min.js',  
  '/src/images/main-image.jpg',
  'https://fonts.googleapis.com/css?family=Roboto:400,700',
  'https://fonts.googleapis.com/icon?family=Material+Icons',
  'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.indigo-pink.min.css'
];

// 1. Instalación y Precaché del App Shell
self.addEventListener('install', function (event) {
  console.log('[Service Worker] Installing Service Worker ...', event);
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then(function (cache) {
        console.log('[Service Worker] Precaching App Shell');
        cache.addAll(STATIC_FILES);
      })
  );
});

// 2. Activación y limpieza de cachés viejos
self.addEventListener('activate', function (event) {
  console.log('[Service Worker] Activating Service Worker ....', event);
  event.waitUntil(
    caches.keys()
      .then(function (keyList) {
        return Promise.all(
          keyList.map(function (key) {
            if (key !== CACHE_STATIC_NAME && key !== CACHE_DYNAMIC_NAME) {
              console.log('[Service Worker] Removing old cache.', key);
              return caches.delete(key);
            }
          })
        );
      })
  );
  return self.clients.claim();
});

// 3. Estrategia de Fetch (Cache-then-network para Firebase y Cache-fallback para lo demás)
self.addEventListener('fetch', function (event) {
  var url = 'https://uteq-2f3ca-default-rtdb.firebaseio.com/POST.json';

  if (event.request.url.indexOf(url) > -1) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then(function (res) {
          var clonedRes = res.clone();
          clearAllData('posts')
            .then(function () {
              return clonedRes.json();
            })
            .then(function (data) {
              for (var key in data) {
                writeData('posts', data[key]);
              }
            });
          return res;
        })
    );
  } else {
    event.respondWith(
      caches.match(event.request)
        .then(function (response) {
          if (response) {
            return response;
          } else {
            return fetch(event.request)
              .then(function (res) {
                return caches.open(CACHE_DYNAMIC_NAME)
                  .then(function (cache) {
                    cache.put(event.request.url, res.clone());
                    return res;
                  });
              })
              .catch(function (err) {
                return caches.open(CACHE_STATIC_NAME)
                  .then(function (cache) {
                    return cache.match('/offline.html');
                  });
              });
          }
        })
    );
  }
});

// 4. Background Sync: Sincronizar publicaciones sin duplicar usando PUT y ID limpio
self.addEventListener('sync', function(event) {
  console.log('[Service Worker] Background syncing', event); 
  
  if (event.tag === 'sync-new-posts') {
    console.log('[Service Worker] Syncing new posts with PUT...'); 
    
    event.waitUntil(
      readAllData('sync-posts')
        .then(function(data) {
          var syncPromises = data.map(function(dt) {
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
              console.log('✅ ¡Post sincronizado desde Background Sync con éxito!', resData);
              return deleteItemFromData('sync-posts', dt.id);
            });
          });

          return Promise.all(syncPromises);
        })
    );
  }
});