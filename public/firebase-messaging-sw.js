importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-messaging-compat.js');

firebase.initializeApp({
    apiKey: "AIzaSyBCuIx00tbY5kTNuh2jNKxwsho0OYCfFiI",
    authDomain: "tennisclub-hub.firebaseapp.com",
    projectId: "tennisclub-hub",
    storageBucket: "tennisclub-hub.firebasestorage.app",
    messagingSenderId: "102083354324",
    appId: "1:102083354324:web:32b429baca69af9d85a541"
});

//Gestione notifiche Web Push native
self.addEventListener('push', (event) => {
    let payload = {
        title: 'TennisClub Hub',
        body: 'Hai un nuovo aggiornamento dal circolo.',
        icon: '/icons/icon-192x192.png'
    };

    if (event.data) {
        let rawText = '';
        try {
            rawText = event.data.text();
        } catch {
            rawText = '';
        }

        if (rawText) {
            try {
                const parsed = JSON.parse(rawText);
                payload = {
                    title: parsed.title || payload.title,
                    body: parsed.body || payload.body,
                    icon: parsed.icon || payload.icon
                };
            } catch {
                payload.body = rawText;
            }
        }
    }

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon: payload.icon,
            badge: '/icons/icon-192x192.png'
        })
    );
});


//Porta in primo piano o apre la PWA quando si clicca sulla notifica
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
            for (const client of clientList) {
                if ('focus' in client) {
                    return client.focus();
                }
            }
            if (clients.openWindow) {
                return clients.openWindow('/');
            }
        })
    );
});