import {initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, setDoc} from 'firebase/firestore';


//Configurazione Firebase
const firebaseConfig = {
  apiKey: "AIzaSyBCuIx00tbY5kTNuh2jNKxwsho0OYCfFiI",
  authDomain: "tennisclub-hub.firebaseapp.com",
  projectId: "tennisclub-hub",
  storageBucket: "tennisclub-hub.firebasestorage.app",
  messagingSenderId: "102083354324",
  appId: "1:102083354324:web:32b429baca69af9d85a541"
};

const VAPID_PUBLIC_KEY = 'BMl01ou7Ph7wkfSHXL7ZjLojeSCpFICasjg69NgG5VN2Fc3h69WfZfbpdz9HqzlVhCJkx7xFB9wwAbQ-HQfEjZE';

//Inizializza l'app Firebase
const app = initializeApp(firebaseConfig);

//Inizializza Authentication
export const auth = getAuth(app);

//Inizializza Firestore con supporto alla cache offline
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

/**
  Converte una chiave VAPID base64url in Uint8Array per PushManager.subscribe
  @param {string} base64String
  @returns {Uint8Array<ArrayBuffer>}
*/
function urlBase64ToUint8Array(base64String){
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
  Richiede il permesso per le notifiche push e registra l'utente nel database con la sottoscrizione
  @param {string} userId
  @returns {Promise<boolean>}
*/
export const requestNotificationPermission = async (userId) => {
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      console.warn('Notifiche push o Web Push non supportate su questo browser');
      return false;
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      console.log("Permesso notifiche negato dall'utente");
      return false;
    }

    // Registra/attende il Service Worker attivo (che importa /firebase-messaging-sw.js tramite vite-plugin-pwa)
    await navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    const swRegistration = await navigator.serviceWorker.ready;

    let subscription = await swRegistration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }

    const subscriptionJson = subscription.toJSON();

    if (userId) {
      await setDoc(doc(db, 'users', userId), {
        pushRegistered: true,
        pushSubscription: subscriptionJson,
        notificationUpdatedAt: new Date()
      }, { merge: true });
    }

    return true;
  } catch (err) {
    console.error("Errore durante l'attivazione delle notifiche: ", err);
    return false;
  }
};