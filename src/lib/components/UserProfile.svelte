<script>
    //@ts-nocheck
    import {db, auth, requestNotificationPermission} from '../../firebase.js';
    import {doc, getDoc, updateDoc} from 'firebase/firestore';
    import {updatePassword, EmailAuthProvider, reauthenticateWithCredential} from 'firebase/auth';
    import {onMount} from 'svelte';

    let {currentUser} = $props();

    let nome = $state('');
    let cognome = $state('');
    let fitpRank = $state('4.NC');
    let role = $state('member');
    let email = $derived(currentUser?.email || '');

    //Campi cambio password
    let currentPassword = $state('');
    let newPassword = $state('');
    let confirmPassword = $state('');

    const fitpOptions = [
        '4.NC', '4.6', '4.5', '4.4', '4.3', '4.2', '4.1',
        '3.5', '3.4', '3.3', '3.2', '3.1',
        '2.8', '2.7', '2.6', '2.5', '2.4', '2.3', '2.2', '2.1',
        '1.20', '1.19','1.18','1.17','1.16','1.15','1.14','1.13','1.12','1.11',
        '1.10','1.9','1.8','1.7','1.6','1.5','1.4','1.3','1.2','1.1',
    ]; //Classifiche FITP

    //Stato per gestire autorizzazione notifiche
    let notificationPermission = $state(
        typeof Notification !== 'undefined' ? Notification.permission : 'default'
    );
    let notifStatus = $state('');
    let requestingNotif = $state(false);

    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    onMount(async () => {
        if(currentUser?.uid){
            if(typeof Notification !== 'undefined'){
                notificationPermission = Notification.permission;
            }
            try{
                const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
                if(userSnap.exists()){
                    const data = userSnap.data();
                    nome = data.nome || '';
                    cognome = data.cognome || '';
                    fitpRank = data.fitpRank || '4.NC';
                    role = data.role || 'member';
                }
            } catch(err){
                console.error("Errore caricamento profilo: ", err);
                errorMessage = "Impossibile caricare i dati del profilo";
            } finally{
                loading = false;
            }
        }
    });

    async function handleSaveProfile(e) {
        e.preventDefault();
        errorMessage = '';
        successMessage = '';

        if(!nome.trim() || !cognome.trim()){
            errorMessage = "Nome e Cognome sono obbligatori";
            return;
        }

        try{
            const updateData = {
                nome: nome.trim(),
                cognome: cognome.trim()
            };

            //Aggiorna classifica FITP solo se account socio
            if(role !== 'gestore'){
                updateData.fitpRank = fitpRank;
            }

            await updateDoc(doc(db, 'users', currentUser.uid), updateData);
            successMessage = "Informazioni personali aggiornate con successo";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore aggiornamento profilo: ", err);
            errorMessage = "Errore durante il salvataggio dei dati";
        }
    }

    async function handleChangePassword(e) {
        e.preventDefault();
        errorMessage = '';
        successMessage = '';

        if(!currentPassword || !newPassword || !confirmPassword){
            errorMessage = "Compila tutti i campi per il cambio password";
            return;
        }

        if(newPassword !== confirmPassword){
            errorMessage = "La password non coincide";
            return;
        }

        if(newPassword.length < 6){
            errorMessage = "La nuova password deve essere di almeno 6 caratteri";
            return;
        }

        try{
            //Autenticazione richiesta da Firebase
            const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
            await reauthenticateWithCredential(auth.currentUser, credential);

            //Modifica password
            await updatePassword(auth.currentUser, newPassword);

            successMessage = "Password modificata con successo";
            setTimeout(() => successMessage = '', 3000);
            currentPassword = '';
            newPassword = '';
            confirmPassword = '';
        } catch(err){
            console.error("Errore cambio password", err);
            if(err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential'){
                errorMessage = "La password attuale non è corretta";
            } else{
                errorMessage = "Impossibile aggiornare la password";
            }
        }
    }

    async function handleEnableNotifications(){
        if(!currentUser) return;

        if(typeof Notification === 'undefined'){
            notifStatus = 'Le notifiche non sono supportate su questo dispositivo/browser';
            return;
        }

        requestingNotif = true;
        notifStatus = 'Attivazione in corso...';

        try{
            const success = await requestNotificationPermission(currentUser.uid);
            notificationPermission = Notification.permission;
            notifStatus = success
                ? 'Notifiche push attive e dispositivo registrato'
                : (Notification.permission === 'denied'
                    ? 'Permesso bloccato dal browser: riabilitalo dalle impostazioni del sito'
                    : 'Permesso non concesso');
            setTimeout(() => notifStatus = '', 3000);
        } catch(err){
            console.error("Errore attivazione notifiche:", err);
            notifStatus = 'Errore durante l\'attivazione delle notifiche';
        } finally{
            requestingNotif = false;
        }
    }
</script>

<div class="surface-card profile-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155; max-width: 600px; margin-left: auto; margin-right: auto;">

    <h3 style="margin-top: 0; color: #38bdf8;">
        ⚙️ Gestione Profilo & Sicurezza
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem; margin-bottom: 1.5rem;">
        Modifica le tue informazioni anagrafiche, aggiorna la tua classifica FITP o cambia la password di accesso.
    </p>

    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    {#if successMessage}
        <div class="alert-success">
            {successMessage}
        </div>
    {/if}

    {#if loading}
        <p style="color: #94a3b8; text-align: center; padding: 2rem;">
            Caricamento profilo...
        </p>
    {:else}
        <!-- FORM DATI PERSONALI -->
        <form onsubmit={handleSaveProfile} style="margin-bottom: 2rem; border-bottom: 1px solid #334155; padding-bottom: 1.5rem;">
            <h4 style="color: #f8fafc; font-size: 1rem; margin-bottom: 1rem;">
                👤 Informazioni Personali
            </h4>

            <div style="margin-bottom: 1rem;">
                <label for="profile-email-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem; color: #94a3b8;">
                    Email di Accesso (Non modificabile):
                </label>
                <input 
                class="field-control"
                id="profile-email-input"
                type="email" 
                value={email} 
                disabled 
                style="border: 1px solid #334155; color: #94a3b8; box-sizing: border-box; cursor: not-allowed;"/>
            </div>

            <div class="grid-2 field-group">
                <div>
                    <label for="profile-nome-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Nome:
                    </label>
                    <input 
                    class="field-control"
                    id="profile-nome-input"
                    type="text" 
                    bind:value={nome} 
                    placeholder="Il tuo nome" 
                    style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;"
                    required/>
                </div>
                <div>
                    <label for="profile-cognome-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Cognome:
                    </label>
                    <input 
                    class="field-control"
                    id="profile-cognome-input"
                    type="text" 
                    bind:value={cognome} 
                    placeholder="Il tuo cognome" 
                    style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;"
                    required/>
                </div>
            </div>

            {#if role !== 'gestore'}
                <div style="margin-bottom: 1.5rem;">
                    <label for="profile-fitprank-select" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Classifica FITP:
                    </label>
                    <select 
                    class="field-control"
                    id="profile-fitprank-select"
                    bind:value={fitpRank} 
                    style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;">
                        {#each fitpOptions as rank}
                            <option value={rank}>{rank}</option>
                        {/each}
                    </select>
                </div>
            {/if}

            <button 
            type="submit" 
            style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.85rem;">
                Salva Modifiche Profilo
            </button>
        </form>

        <!-- FORM CAMBIO PASSWORD -->
        <form onsubmit={handleChangePassword}>
            <h4 style="color: #f8fafc; font-size: 1rem; margin-bottom: 1rem;">
                🔒 Sicurezza & Password
            </h4>

            <div style="margin-bottom: 1rem;">
                <label for="profile-currentpass-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Password Attuale:
                </label>
                <input 
                class="field-control"
                id="profile-currentpass-input"
                type="password" 
                bind:value={currentPassword} 
                placeholder="Inserisci la password attuale" 
                style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;"/>
            </div>

            <div style="margin-bottom: 1rem;">
                <label for="profile-newpass-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Nuova Password:
                </label>
                <input 
                class="field-control"
                id="profile-newpass-input"
                type="password" 
                bind:value={newPassword} 
                placeholder="Minimo 6 caratteri" 
                style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;"/>
            </div>

            <div style="margin-bottom: 1.5rem;">
                <label for="profile-confirmpass-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Conferma Nuova Password:
                </label>
                <input 
                class="field-control"
                id="profile-confirmpass-input"
                type="password" 
                bind:value={confirmPassword} 
                placeholder="Ripeti la nuova password" 
                style="border: 1px solid #475569; background: #0f172a; box-sizing: border-box;"/>
            </div>

            <button 
            type="submit" 
            style="background: #0f766e; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.85rem;">
                Aggiorna Password
            </button>
        </form>

        <!-- SEZIONE NOTIFICHE PUSH -->
        <div class="section-divider" style="border-top: 1px solid #334155;">
            <h4 style="color: #f8fafc; font-size: 1rem; margin-bottom: 0.5rem;">
                🔔 Notifiche Push
            </h4>
            <p style="color: #94a3b8; font-size: 0.85rem; margin-top: 0; margin-bottom: 1rem;">
                Stato permesso browser:
                {#if notificationPermission === 'granted'}
                    <strong style="color: #86efac;">Già concesso</strong>
                {:else if notificationPermission === 'denied'}
                    <strong style="color: #fca5a5;">Negato</strong>
                {:else}
                    <strong style="color: #fde047;">Non ancora richiesto</strong>
                {/if}
            </p>

            <button
            type="button"
            onclick={handleEnableNotifications}
            disabled={requestingNotif || notificationPermission === 'denied'}
            style="background: {notificationPermission === 'granted' ? '#1e3a8a' : '#2563eb'}; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 6px; font-weight: bold; cursor: {requestingNotif || notificationPermission === 'denied' ? 'not-allowed' : 'pointer'}; font-size: 0.85rem; opacity: {notificationPermission === 'denied' ? '0.6' : '1'};">
                {notificationPermission === 'granted' ? 'Aggiorna / Verifica Notifiche Push' : 'Attiva Notifiche Push'}
            </button>

            {#if notifStatus}
                <p style="font-size: 0.85rem; color: #94a3b8; margin-top: 0.75rem; margin-bottom: 0;">
                    {notifStatus}
                </p>
            {/if}
        </div>

    {/if}
</div>

<style>
  .profile-card {
    max-width: 600px;
    margin: 0 auto 1.5rem auto;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .profile-card {
      margin-bottom: 0.9rem;
    }
  }
</style>