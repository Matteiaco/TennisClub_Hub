<script>
    //@ts-nocheck
    import {db, auth} from '../../firebase.js';
    import {signOut} from 'firebase/auth';
    import {doc, getDoc} from 'firebase/firestore';
    import {onMount} from 'svelte';

    import CourtManager from "./CourtManager.svelte";
    import StringingManager from "./StringingManager.svelte";
    import StringCatalogManager from "./StringCatalogManager.svelte";
    import CourtManagerBooking from './CourtManagerBooking.svelte';
    import BulletinBoard from './BulletinBoard.svelte';
    import ClubRanking from './ClubRanking.svelte';
    import UserProfile from './UserProfile.svelte';
    import MembersManager from './MembersManager.svelte';

    let {currentUser} = $props();

    let currentView = $state('home');  //Vista corrente della pagina
    let displayName = $state('Gestore');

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

<div class = "manager-shell">

    {#if !isOnline}
        <div style="background: #b45309; color: white; text-align: center; padding: 0.5rem; font-size: 0.85rem; font-weight: 500;">
            ⚠️ Connessione assente: stai visualizzando i dati memorizzati in locale.
        </div>
    {/if}

    <!-- Barra Superiore Gestore -->
    <div class = "manager-header">
        <div style = "min-width: 0; flex: 1 1 220px;">
            <h2 style="margin: 0; font-size: 1.3rem;">
                🛠️ TennisClub Hub — Direzione Circolo
            </h2>
            <p style="margin: 0.2rem 0 0 0; font-size: 0.85rem; opacity: 0.8;">
                Gestore: <strong>{displayName}</strong>
            </p>
        </div>
        <div class="action-row manager-actions">
            {#if currentView !== 'home'}
                <button 
                type="button" 
                onclick={async () => {
                    currentView = 'home';
                    await loadDisplayName();
                }}
                style="background: #334155; color: white; border: 1px solid #475569; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; min-width: 0; max-width: 100%; box-sizing: border-box;">
                    🏠 Torna alla Home
                </button>
            {/if}

            <button 
            type="button" 
            onclick={() => currentView = 'profile'}
            style="background: #334155; color: white; border: 1px solid #475569; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; min-width: 0; max-width: 100%; box-sizing: border-box;">
                ⚙️ Profilo
            </button>    

            <button 
            type="button" 
            onclick={handleLogout}
            style="background: #ef4444; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; min-width: 0; max-width: 100%; box-sizing: border-box;">
                🚪 Esci
            </button>

        </div>
        
    </div>

    <!-- Contenuto in base alla vista scelta -->
    {#if currentView === 'home'}
        <div class="manager-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem;">
            <!-- Card Gestione Campi -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'courts'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'courts')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🏟️ Gestione Campi
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Aggiungi, modifica o rimuovi i campi da tennis del circolo e verifica la configurazione.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Gestisci campi →
                </span>
            </div>

            <!-- Card Tabellone & Prenotazioni Campi -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'court-bookings'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'court-bookings')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    📅 Tabellone & Prenotazioni
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Visualizza le prenotazioni attive, riserva slot per corsi o tornei e cancella prenotazioni.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Apri tabellone →
                </span>
            </div>

            <!-- Card Richieste Incordatura -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'requests'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'requests')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🛠️ Richieste Incordatura
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Visualizza e gestisci lo stato delle racchette in lavorazione, in attesa o completate.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Gestisci richieste →
                </span>
            </div>

            <!-- Card Catalogo Corde -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'catalog'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'catalog')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    🧶 Catalogo Corde & Scorte
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Gestisci le matasse di corda disponibili, aggiorna le scorte e monitora i consumi.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Gestisci catalogo →
                </span>
            </div>

            <!-- Card Bacheca Annunci (Gestore) -->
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
                    Pubblica comunicati ufficiali o visualizza gli annunci pubblicati dai soci.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Gestisci bacheca →
                </span>
            </div>

            <!-- Card Ranking -->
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
                    Consulta il ranking FITP di tutti i soci registrati nel circolo.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Visualizza classifica →
                </span>
            </div>

            <!-- Card Gestione Soci & Classifiche -->
            <div 
            class="nav-card"
            role="button"
            tabindex="0"
            onclick={() => currentView = 'members-manager'}
            onkeydown={(e) => e.key === 'Enter' && (currentView = 'members-manager')}>
                <h3 style="margin-top: 0; color: #38bdf8;">
                    👥 Gestione Soci & Classifiche
                </h3>
                <p style="color: #94a3b8; font-size: 0.9rem;">
                    Cerca i soci nell'anagrafica e aggiorna le classifiche FITP in tempo reale.
                </p>
                <span style="font-weight: bold; font-size: 0.85rem; color: #38bdf8;">
                    Gestisci soci →
                </span>
            </div>

        </div>

    {:else if currentView === 'courts'}
        <CourtManager />

    {:else if currentView === 'requests'}
        <StringingManager {currentUser} />

    {:else if currentView === 'catalog'}
        <StringCatalogManager />

    {:else if currentView === 'court-bookings'}
        <CourtManagerBooking {currentUser} />

    {:else if currentView === 'bulletin'}
        <BulletinBoard {currentUser} isManager = {true}/>

    {:else if currentView === 'ranking'}
        <ClubRanking {currentUser}/>

    {:else if currentView === 'profile'}
        <UserProfile {currentUser} />

    {:else if currentView === 'members-manager'}
        <MembersManager/>

    {/if}
</div>

<style>
  .manager-shell {
    width: 100%;
    max-width: 1000px;
    min-width: 0;
    margin: 0 auto;
    padding: 0.75rem;
    box-sizing: border-box;
  }

  .manager-header {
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

  .manager-header > div:first-child {
    flex: 1 1 220px;
    min-width: 0;
    max-width: 100%;
  }

  .manager-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  .manager-actions button {
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  @media (min-width: 640px) {
    .manager-shell {
      padding: 1rem;
    }

    .manager-header {
      padding: 1rem 1.5rem;
      margin-bottom: 1.75rem;
    }
  }

  @media (max-width: 520px) {
    .manager-actions {
      width: 100%;
    }

    .manager-actions button {
      flex: 1 1 auto;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .manager-header {
      padding: 0.7rem 1rem;
      margin-bottom: 1rem;
    }

    .manager-grid {
      gap: 0.85rem;
    }
  }
</style>