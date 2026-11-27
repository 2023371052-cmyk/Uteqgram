importScripts('/src/js/idb.js');
importScripts('/src/js/utility.js');

var CACHE_STATIC_NAME = 'static-v9';
var CACHE_DYNAMIC_NAME = 'dynamic-v8';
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
  '/src/images/icon-192x192.png',
  '/src/images/icon-512x512.png',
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

// 4. Background Sync: Sincronizar publicaciones y notificar al subir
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
            var postTitle = dt.title || 'Nueva publicación';
            var postLocation = dt.location || 'UTEQ';

            return fetch(singlePostUrl, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              },
              body: JSON.stringify({
                id: cleanId,
                title: postTitle,
                location: postLocation,
                image: dt.image
              })
            })
              .then(function (res) {
                if (!res.ok) {
                  throw new Error('Error HTTP al subir el post: ' + res.status);
                }
                return res.json();
              })
              .then(function (resData) {
                console.log('Post sincronizado desde Background Sync con exito:', resData);
                return deleteItemFromData('sync-posts', dt.id).then(function () {
                  return self.registration.showNotification('UTEQGram · ¡Ya se subió tu post!', {
                    body: '"' + postTitle + '"' + (postLocation ? ' en ' + postLocation : '') + ' ya está publicado.',
                    icon: '/src/images/icon-192x192.png',
                    badge: '/src/images/icon-192x192.png',
                    vibrate: [120, 60, 120],
                    tag: 'uteqgram-post-' + cleanId,
                    renotify: true,
                    data: {
                      url: '/?postId=' + encodeURIComponent(cleanId),
                      postId: cleanId
                    },
                    actions: [
                      { action: 'view', title: 'Ver publicación' },
                      { action: 'close', title: 'Cerrar' }
                    ]
                  });
                });
              });
          });

          return Promise.all(syncPromises);
        })
    );
  }
});

// 5. Redireccion al hacer clic en la notificacion
self.addEventListener('notificationclick', function (event) {
  var notification = event.notification;
  var action = event.action;

  notification.close();

  if (action === 'close') {
    return;
  }

  var targetPath = (notification.data && notification.data.url) ? notification.data.url : '/';
  var targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          var client = clientList[i];
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
  );
});