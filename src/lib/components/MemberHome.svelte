<script>
    //@ts-nocheck
    import {auth, db} from '../../firebase.js';
    import {signOut} from 'firebase/auth';
    import {onMount} from 'svelte';
    import {doc, getDoc} from 'firebase/firestore';
    
    import CourtBooking from "./CourtBooking.svelte";
    import Locker from "./Locker.svelte";
    import StringingRequest from './StringingRequest.svelte';
    import BulletinBoard from './BulletinBoard.svelte';
    import ClubRanking from './ClubRanking.svelte';
    import UserProfile from './UserProfile.svelte';
  

    let {currentUser} = $props();

    let currentView = $state('home'); //Vista corrente della pagina
    let displayName = $state('Socio');

    let isOnline = $state(navigator.onLine);

    // Recupera nome e cognome aggiornati del gestore da Firestore
    async function loadDisplayName() {
        if (!currentUser?.uid) return;

        try {
            const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
            if (userSnap.exists()) {
                const profile = userSnap.data();
                if (profile.nome && profile.cognome) {
                    displayName = `${profile.nome} ${profile.cognome}`;
                }
            }
        } catch (err) {
            console.warn("Impossibile recuperare il nome utente:", err);
        }
    }


    onMount(async () => {

        const updateOnlineStatus = () => isOnline = navigator.onLine;
        window.addEventListener('online', updateOnlineStatus);
        window.addEventListener('offline', updateOnlineStatus);

        await loadDisplayName();

        return () => {
            window.removeEventListener('online', updateOnlineStatus);
            window.removeEventListener('offline', updateOnlineStatus);
        };
    });

    async function handleLogout() {
        try {
            await signOut(auth);
        } catch (err){
            console.error("Errore durante il logout:", err);
        }
    }
</script>

<div class="member-shell">

    {#if !isOnline}
        <div style="background: #b45309; color: white; text-align: center; padding: 0.5rem; font-size: 0.85rem; font-weight: 500;">
            ⚠️ Connessione assente: stai visualizzando i dati memorizzati in locale.
        </div>
    {/if}

    <!-- Barra Superiore Socio -->
    <div class="member-header">
        <div>
            <h2 style="margin: 0; font-size: 1.3rem;">
                🎾 TennisClub Hub — Area Socio
            </h2>
            <p style="margin: 0.2rem 0 0 0; font-size: 0.85rem; opacity: 0.8;">
                Benvenuto, <strong>{displayName}</strong>
            </p>
        </div>
        <!-- Tasti azione-->
        <div class="action-row member-actions">
            {#if currentView !== 'home'}
                <button 
                type="button" 
                onclick={async () => {
                    currentView = 'home';
                    await loadDisplayName();
                }}
                style="background: #334155; color: white; border: 1px solid #475569; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
                    🏠 Torna alla Home
                </button>
            {/if}

            <button 
            type="button" 
            onclick={() => currentView = 'profile'}
            style="background: #334155; color: white; border: 1px solid #475569; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
                ⚙️ Profilo
            </button>   

            <button 
            type="button" 
            onclick={handleLogout}
            style="background: #ef4444; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
                🚪 Esci
            </button>
            
        </div>
    </div>

    <!-- Contenuto in base alla vista scelta -->
    {#if currentView === 'home'}
        <div class="member-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem;">
            
            <!-- Card Locker -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'locker'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'locker')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🎾 Locker
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Gestisci le tue racchette.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Accedi al modulo →
                </span>
            </div>

            <!-- Card Richiesta Incordature -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'stringing'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'stringing')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🧵 Richieste Incordatura
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Invia una nuova richiesta di incordatura per le tue racchette e monitora lo stato dei lavori in corso.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Accedi al modulo →
                </span>
            </div>

            <!-- Card Prenotazione Campi -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'courts'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'courts')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🏟️ Prenotazione Campi
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Visualizza la disponibilità dei campi indoor/outdoor e prenota i tuoi slot orari nei prossimi 14 giorni.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Accedi al modulo →
                </span>
            </div>

            <!-- Card Bacheca Annunci -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'bulletin'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'bulletin')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    📌 Bacheca Annunci
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Leggi i comunicati ufficiali e pubblica annunci per trovare partner di allenamento.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Apri bacheca →
                </span>
            </div>

            <!-- Card Classifica -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'ranking'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'ranking')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🏆 Ranking del Circolo
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Consulta la classifica FITP e la posizione degli altri soci tesserati.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Visualizza classifica →
                </span>
            </div>

        </div>

    {:else if currentView === 'courts'}
        <CourtBooking {currentUser} />

    {:else if currentView === 'locker'}
        <Locker {currentUser} />

    {:else if currentView === 'stringing'}
        <StringingRequest {currentUser} />

    {:else if currentView === 'bulletin'}
        <BulletinBoard {currentUser} isManager = {false}/>

    {:else if currentView === 'ranking'}
        <ClubRanking {currentUser}/>

    {:else if currentView === 'profile'}
        <UserProfile {currentUser} />
    {/if}
</div>

<style>
  .member-shell {
    width: 100%;
    max-width: 1000px;
    min-width: 0;
    margin: 0 auto;
    padding: 0.75rem;
    box-sizing: border-box;
  }

  .member-header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 0.85rem;
    min-width: 0;
    max-width: 100%;
    background: #1e293b;
    color: white;
    padding: 1rem 1.25rem;
    border-radius: 8px;
    margin-bottom: 1.25rem;
    box-sizing: border-box;
  }

  .member-header > div:first-child {
    flex: 1 1 220px;
    min-width: 0;
    max-width: 100%;
  }

  .member-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  .member-actions button {
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  @media (min-width: 640px) {
    .member-shell {
      padding: 1rem;
    }

    .member-header {
      padding: 1rem 1.5rem;
      margin-bottom: 1.75rem;
    }
  }

  @media (max-width: 520px) {
    .member-actions {
      width: 100%;
    }

    .member-actions button {
      flex: 1 1 auto;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .member-header {
      padding: 0.7rem 1rem;
      margin-bottom: 1rem;
    }

    .member-grid {
      gap: 0.85rem;
    }
  }
</style>