<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, query, where, addDoc, deleteDoc, updateDoc, doc, onSnapshot} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();
    let rackets = $state([]);
    let myRequests = $state([]);
    let brand = $state('');
    let model = $state('');
    let weight = $state('300'); //Peso racchetta default
    let headSize = $state('100'); //Dimensione piatto corde default
    let pattern = $state('16x19'); //Default string pattern
    let tension = $state('24'); //Tensione corde default
    let loading = $state(true);
    let errorMessage = $state('');

    // Stato per la modifica inline
    let editingRacketId = $state(null);
    let editWeight = $state('');
    let editTension = $state('');

    let unsubRackets =  null;
    let unsubRequests = null;

    onMount(() => {
        if(!currentUser) return;

        //Vede in tempo reale le racchette dell'utente loggato
        const qRackets = query(collection(db, 'rackets'), where('userId', '==', currentUser.uid));

        unsubRackets = onSnapshot(qRackets, (snapshot) => {
            let loadedRackets =[];
            snapshot.forEach((docSnap) => {
                loadedRackets.push({id: docSnap.id, ...docSnap.data()});
            });
            rackets = loadedRackets;
            loading = false; 
        }, (error) => {
            console.error("Errore caricamento racchette: ", error);
            errorMessage = "Errore nel caricamento del locker";
            loading = false;
        });

        //Vede in tempo reale le richieste di incordatura, per capire quali racchette sono disponibili
        const qRequests = query(collection(db, 'stringingRequests'), where('userId', '==', currentUser.uid));
        unsubRequests = onSnapshot(qRequests, (snapshot) => {
            let loadedReqs = [];
            snapshot.forEach((docSnap) => {
                loadedReqs.push({id: docSnap.id, ...docSnap.data()});
            });
            myRequests = loadedReqs;
        });
    });

    onDestroy(() => {
        if(unsubRackets) unsubRackets();
        if(unsubRequests) unsubRequests();
    });

    async function handleAddRacket(e){
        e.preventDefault();
        errorMessage = '';
        try{
            await addDoc(collection(db, 'rackets'), {
                userId: currentUser.uid,
                brand: brand.trim(),
                model: model.trim(),
                weight: String(weight).trim(),
                headSize: String(headSize).trim(),
                pattern: pattern.trim(),
                tension: tension.trim(),
                createdAt: new Date().toISOString()                
            });

            //Reset form
            brand = '';
            model = '';
            pattern ='16x19';
            tension = '24';
            weight = '300';
            headSize = '100';
        } catch(err){
            console.error("Errore salvataggio racchetta: ", err);
            errorMessage = "Impossibile aggiungere la racchetta";
        }
    }

    //Modalità di modifica racchetta
    function startEditing(racket){
        editingRacketId = racket.id;
        editWeight = racket.weight || '300';
        editTension = racket.tension || '24';
    }

    //Annulla modifica
    function cancelEditing(){
        editingRacketId = null;
        editWeight = '';
        editTension = '';
    }

    //Salva modifiche racchetta
    async function handleSaveEdit(racketId){
        try{
            await updateDoc(doc(db, 'rackets', racketId), {
                weight: String(editWeight).trim() || '300',
                tension: String(editTension).trim() || '24',
                updatedAt: new Date().toISOString()
            });
            editingRacketId = null;
        } catch(err){
            console.error("Errore aggiornamento racchetta: ", err);
            errorMessage = "Impossibile aggiornare i dati della racchetta";
        }
    }

    async function handleDeleteRacket(racketId){
        if(!confirm("Sei sicuro di voler rimuovere questa racchetta dal tuo locker?")) return;
        try{
            await deleteDoc(doc(db, 'rackets', racketId));
        } catch(err){
            console.error("Errore rimozione racchetta: ", err);
            errorMessage = "Impossibile rimuovere la racchetta";
        }
    }
</script>

<div class="surface-card locker-card" style="border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
    <h3 style = "color: #38bdf8">
        🎾 Il mio Locker Racchette
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Registra le tue racchette per richiederne l'incordatura in un click.
    </p>

    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    <!-- Lista racchette esistenti -->
    {#if loading}
        <p style="color: #94a3b8;">
            Caricamento racchette...
        </p>
    {:else if rackets.length === 0}
        <p style="font-style: italic; color: #94a3b8;">
            Il tuo locker è vuoto
        </p>
    {:else}
        <div class="cards-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
            {#each rackets as racket (racket.id)}
                <!-- Verifica se questa specifica racchetta ha una richiesta attiva -->
                {@const activeReq = myRequests.find(req => req.racketId === racket.id && (req.status === 'In attesa' || req.status === 'In lavorazione'))}
                <!-- Verifica se l'utente sta modificando questa racchetta -->
                {@const isEditing = editingRacketId === racket.id}
                    
                <!-- Stili dinamici per le racchette -->
                {@const cardBg = activeReq ? (activeReq.status === 'In lavorazione' ? '#dbeafe' : '#fef3c7') : '#0f172a'}
                {@const cardBorder = activeReq ? (activeReq.status === 'In lavorazione' ? '#3b82f6' : '#f59e0b') : '#334155'}
                {@const badgeBg = activeReq?.status === 'In lavorazione' ? '#1e40af' : '#f59e0b'}
                
                <div style="border: 1px solid {cardBorder}; padding: 1rem; border-radius: 6px; background: {cardBg}; position: relative; transition: background 0.2s;">
                    
                    <!-- Badge visivo se è in corso un'incordatura -->
                    {#if activeReq}
                        <div style="margin-bottom: 0.5rem;">
                            <span style="background: {badgeBg}; color: white; font-size: 0.7rem; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: bold; display: inline-block;">
                                ⏳ {activeReq.status === 'In lavorazione' ? 'In lavorazione' : 'In attesa'}
                            </span>
                        </div>
                    {/if}

                    <h4 style="margin: 0 0 0.5rem 0; color: {activeReq ? '#0f172a': 'white'};">
                        {racket.brand} {racket.model}
                    </h4>

                    {#if isEditing}
                        <!-- Modifica Stats-->
                        <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.8rem; background: #0f172a; padding: 0.6rem; border-radius: 4px; border: 1px solid #334155;">
                            <div>
                                <label for="edit-weight-{racket.id}" style="font-size: 0.8rem; font-weight: bold; display: block;">
                                    Peso (g):
                                </label>
                                <input id="edit-weight-{racket.id}" type="number" bind:value={editWeight} style="background: #1e293b; color: white; border: 1px solid #475569; width: 100%; padding: 0.3rem; box-sizing: border-box; border-radius: 4px;" />
                            </div>
                            <div>
                                <label for="edit-tension-{racket.id}" style="font-size: 0.8rem; font-weight: bold; display: block;">
                                    Tensione abituale (kg):
                                </label>
                                <input id="edit-tension-{racket.id}" type="text" bind:value={editTension} style="background: #1e293b; color: white; border: 1px solid #475569; width: 100%; padding: 0.3rem; box-sizing: border-box; border-radius: 4px;" />
                            </div>
                            <p style="margin: 0.2rem 0 0 0; font-size: 0.75rem; color: #94a3b8; font-style: italic;">
                                Piatto ({racket.headSize || '100'} in²) e Schema ({racket.pattern}) non modificabili.
                            </p>
                            </div>

                            <!-- Pulsanti Salva / Annulla -->
                            <div style="display: flex; gap: 0.5rem;">
                                <button
                                type="button" 
                                onclick={() => handleSaveEdit(racket.id)} 
                                style="background: #10b981; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold;">
                                    Salva
                                </button>
                                <button
                                type="button" 
                                onclick={cancelEditing} 
                                style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                    Annulla
                                </button>
                        </div>
                    {:else}
                        <!-- Visualizzazione standard -->
                        <p style="margin: 0.2rem 0; font-size: 0.9rem; color: {activeReq ? '#0f172a': 'white'};">
                            Peso: <strong>{racket.weight} g</strong> | Piatto: <strong>{racket.headSize} in²</strong>
                        </p>
                        <p style="margin: 0.2rem 0; font-size: 0.9rem; color: {activeReq ? '#0f172a': 'white'};">
                            Schema Corde: <strong>{racket.pattern}</strong>
                        </p>
                        <p style="margin: 0.2rem 0; font-size: 0.9rem; color: {activeReq ? '#0f172a': 'white'};">
                            Tensione Abituale: <strong>{racket.tension} kg</strong>
                        </p>
                        {#if !activeReq}
                            <div style="margin-top: 0.8rem; display: flex; gap: 0.5rem;">
                                <button
                                type="button" 
                                onclick={() => startEditing(racket)} 
                                style="background: #0284c7; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                    ✏️ Modifica
                                </button>
                                <button 
                                type="button"
                                onclick={() => handleDeleteRacket(racket.id)} 
                                style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                    Rimuovi
                                </button>
                            </div>
                        {:else}
                            <p style="margin: 0.8rem 0 0 0; font-size: 0.75rem; color: #b45309; font-style: italic;">
                                Impossibile modificare o rimuovere finché ha una richiesta attiva
                            </p>
                        {/if}
                    {/if}
                </div>
            {/each}
        </div>
    {/if}

    <!-- Form aggiunta nuova racchetta -->
    <form onsubmit={handleAddRacket} style="background: #0f172a; padding: 1.15rem; border-radius: 6px; border: 1px solid #334155; color: #f8fafc;">
        <h4 style="margin-top: 0; margin-bottom: 0.8rem;">
            Aggiungi una nuova racchetta
        </h4>
        <div class = "grid-2 field-control" style="margin-bottom: 0.8rem;">
            <input type="text" placeholder="Marca (es. Babolat, Wilson)" bind:value={brand} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
            <input type="text" placeholder="Modello (es. Pure Drive)" bind:value={model} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
        </div>
        <div class = "grid-2 field-control" style="margin-bottom: 0.8rem;">
            <input type="number" placeholder="Peso in grammi (es. 300)" bind:value={weight} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
            <input type="number" placeholder="Piatto corde in in² (es. 100)" bind:value={headSize} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
        </div>
        <div class = "grid-2 field-control" style="margin-bottom: 0.8rem;">
            <input type="text" placeholder="Schema Corde (es. 16x19)" bind:value={pattern} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
            <input type="text" placeholder="Tensione (kg)" bind:value={tension} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
        </div>
        <button type="submit" style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 4px; cursor: pointer;">
            Registra Racchetta
        </button>
  </form>
</div>

<style>
  .locker-card {
    margin-bottom: 1.5rem;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .locker-card {
      margin-bottom: 0.9rem;
    }
  }
</style>