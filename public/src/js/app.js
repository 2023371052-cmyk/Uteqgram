var deferredPrompt;
var enableNotificationsButtons = document.querySelectorAll('.enable-notifications');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('/sw.js')
    .then(function () {
      console.log('Service Worker registered');
    })
    .catch(function (err) {
      console.log('Error registering Service Worker:', err);
    });
}

window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault();
  deferredPrompt = event;
  return false;
});

function displayConfirmNotification() {
  if ('serviceWorker' in navigator) {
    var options = {
      body: '¡Notificaciones activadas en UTEQGram! Te avisaremos cuando se publiquen nuevos momentos.',
      icon: '/src/images/icon-192x192.png',
      badge: '/src/images/icon-192x192.png',
      dir: 'ltr',
      lang: 'es-MX',
      vibrate: [100, 50, 200],
      tag: 'confirm-notification',
      renotify: true,
      data: {
        url: '/'
      },
      actions: [
        { action: 'view', title: 'Abrir UTEQGram' },
        { action: 'close', title: 'Cerrar' }
      ]
    };

    navigator.serviceWorker.ready
      .then(function (swreg) {
        swreg.showNotification('Notificaciones activadas', options);
      });
  }
}

function askForNotificationPermission() {
  if (!('Notification' in window)) {
    alert('Este navegador no soporta notificaciones.');
    return;
  }

  Notification.requestPermission(function (result) {
    console.log('Elección del usuario:', result);
    if (result !== 'granted') {
      console.log('Permiso de notificaciones denegado.');
    } else {
      displayConfirmNotification();
    }
  });
}

if ('Notification' in window) {
  for (var i = 0; i < enableNotificationsButtons.length; i++) {
    enableNotificationsButtons[i].style.display = 'inline-block';
    enableNotificationsButtons[i].addEventListener('click', askForNotificationPermission);
  }
}