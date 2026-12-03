// @ts-nocheck
import {writable} from 'svelte/store';
import {auth, db} from '../../firebase.js';
import {onAuthStateChanged} from 'firebase/auth';
import {doc, getDoc} from 'firebase/firestore';

export const userStore = writable({
    user: null,
    profile: null,
    loading: true
});

//Ascolta i cambiamenti di stato dell'autenticazione in real-time
onAuthStateChanged(auth, async (user) => {
    if(user) {
        //Recupera il profilo e il ruolo da firestore
        try{
            const userDocRef = doc(db, 'users', user.uid);
            const userSnap = await getDoc(userDocRef);

            const profileData = userSnap.exists() ? userSnap.data() : null;

            userStore.set({
                user: user,
                profile: profileData,
                loading: false
            });

        } catch (err){
            console.error("Errore recupero profilo utente: ", err);
            userStore.set({user, profile: null, loading: false});
        }
    }  else{
        userStore.set({user: null, profile: null, loading: false});
    }
});