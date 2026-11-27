importScripts('/src/js/idb.js');
importScripts('/src/js/utility.js');

var CACHE_STATIC_NAME = 'static-v8';
var CACHE_DYNAMIC_NAME = 'dynamic-v7';
var STATIC_FILES = [
  '/',
  '/help',
  '/help/index.html',
  '/index.html',
  '/offline.html',
  '/src/css/app.css',
  '/src/css/feed.css',
  '/src/js/app.js',
  '/src/js/feed.js',
  '/src/images/main-image.jpg',
  '/src/images/main-image-ig.jpg',
  'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.min.js',
  'https://fonts.googleapis.com/css?family=Roboto:400,700',
  'https://fonts.googleapis.com/icon?family=Material+Icons',
  'https://cdnjs.cloudflare.com/ajax/libs/material-design-lite/1.3.0/material.indigo-pink.min.css'
];

// 1. Instalacion y Prec cache del App Shell
self.addEventListener('install', function (event) {
  console.log('[Service Worker] Installing Service Worker ...', event);
  event.waitUntil(
    caches.open(CACHE_STATIC_NAME)
      .then(function (cache) {
        console.log('[Service Worker] Precaching App Shell');
        return cache.addAll(STATIC_FILES);
      })
  );
});

// 2. Activacion y limpieza de caches viejos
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

// 3. Estrategia de Fetch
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
                if (data[key] && typeof data[key] === 'object') {
                  if (!data[key].id) {
                    data[key].id = key;
                  }
                  writeData('posts', data[key]);
                }
              }
            });
          return res;
        })
        .catch(function (err) {
          console.log('[Service Worker] Error fetching Firebase posts, falling back to cache/IDB:', err);
          return caches.match(event.request);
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
                    if (res && res.status === 200 && res.type === 'basic') {
                      cache.put(event.request.url, res.clone());
                    }
                    return res;
                  });
              })
              .catch(function (err) {
                if (event.request.headers.get('accept') && event.request.headers.get('accept').indexOf('text/html') !== -1) {
                  return caches.open(CACHE_STATIC_NAME)
                    .then(function (cache) {
                      return cache.match('/offline.html');
                    });
                }
                return new Response('', { status: 503, statusText: 'Service Unavailable' });
              });
          }
        })
    );
  }
});

// 4. Background Sync: Sincronizar publicaciones sin duplicar usando PUT y ID limpio
self.addEventListener('sync', function (event) {
  console.log('[Service Worker] Background syncing', event);

  if (event.tag === 'sync-new-posts') {
    console.log('[Service Worker] Syncing new posts with PUT...');

    event.waitUntil(
      readAllData('sync-posts')
        .then(function (data) {
          var syncPromises = data.map(function (dt) {
            var cleanId = String(dt.id).replace(/[:\.]/g, '-');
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
              console.log('Post sincronizado desde Background Sync con exito:', resData);
              return deleteItemFromData('sync-posts', dt.id);
            });
          });

          return Promise.all(syncPromises);
        })
    );
  }
});