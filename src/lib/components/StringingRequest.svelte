<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, doc, getDoc, updateDoc, onSnapshot, query, where, orderBy, increment} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();
    
    let rackets = $state([]);
    let catalog = $state([]);
    let myRequests = $state([]);

    let selectedRacketId = $state('');
    let stringSource = $state('catalog');// catalog->corda scelta dal catalogo oppure personal->matassa personale
    let selectedStringId = $state('');
    let personalStringDetails = $state('');
    let tension = $state('24');
    let notes = $state('');

    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    let unsubRackets = null;
    let unsubCatalog = null;
    let unsubRequests = null;

    //Racchette selezionabili: quelle che non sono in attesa o in lavorazione
    let availableRackets = $derived(
        rackets.filter(racket => {
        const activeRequest = myRequests.find(req => 
            req.racketId === racket.id && 
            (req.status === 'In attesa' || req.status === 'In lavorazione')
        );
        return !activeRequest; //Includi solo se NON ha richieste attive
        })
    );

    //Mantiene selectedRacketId sincronizzato con le racchette ancora disponibili
    $effect(() => {
        if (availableRackets.length === 0) {
            selectedRacketId = '';
            return;
        }

        const stillAvailable = availableRackets.some(r => r.id === selectedRacketId);
        if (!stillAvailable) {
            const nextRacket = availableRackets[0];
            selectedRacketId = nextRacket.id;
            if (nextRacket.tension) {
                tension = nextRacket.tension;
            }
        }
    });

    onMount(() => {
        if (!currentUser) return;

        //Carica le racchette del socio dal Locker
        const qRackets = query(collection(db, 'rackets'), where('userId', '==', currentUser.uid));
        unsubRackets = onSnapshot(qRackets, (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            rackets = list;
            if(list.length > 0 && !selectedRacketId){
                selectedRacketId = list[0].id;
                tension = list[0].tension || '24';
            }
        });

        //Carica il catalogo corde
        const qCatalog = query(collection(db, 'stringCatalog'), orderBy('brand'));
        unsubCatalog = onSnapshot(qCatalog, (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            catalog = list;
            if(list.length > 0 && !selectedStringId){
                selectedStringId = list[0].id;
            }
        });

        //Carica le richieste di incordatura del socio
        const qRequests = query(collection(db, 'stringingRequests'), where('userId', '==', currentUser.uid));
        unsubRequests = onSnapshot(qRequests, (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            //Ordina per data decrescente
            myRequests = list.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
            loading = false;
            }, (err) => {
                console.error("Errore caricamento richieste: ", err);
                errorMessage = "Impossibile caricare lo storico delle richieste";
                loading = false;
            });
    });

    onDestroy(() => {
        if (unsubRackets) unsubRackets();
        if (unsubCatalog) unsubCatalog();
        if (unsubRequests) unsubRequests();
    });

    //Lavori attivi (In attesa o In lavorazione)
    let activeRequests = $derived(
        myRequests
        .filter(r => r.status === 'In attesa' || r.status === 'In lavorazione')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    );

    //Lavori completati o annullati
    let completedRequests = $derived(
        myRequests
        .filter(r => r.status === 'Completata' || r.status === 'Annullata')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    );

    //Formattare la data
    function formatDateTime(isoString) {
        if (!isoString) return '';
        const date = new Date(isoString);
        return date.toLocaleDateString('it-IT', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    //Quando cambia la racchetta selezionata aggiorna la tensione predefinita, se disponibile
    function handleRacketChange(e){
        selectedRacketId = e.target.value;
        const found = rackets.find(r => r.id === selectedRacketId);
        if(found && found.tension){
            tension = found.tension;
        }
    }

    async function handleSubmitRequest(e){
        e.preventDefault();
        errorMessage = '';
        successMessage = '';

        if(!selectedRacketId){
            errorMessage = "Seleziona una racchetta dal tuo Locker";
            return;
        }

        const selectedRacket = rackets.find(r => r.id === selectedRacketId);
        if (!selectedRacket) {
            errorMessage = "Racchetta non trovata";
            return;
        }

        if(stringSource === 'catalog' && !selectedStringId){
            errorMessage = "Seleziona una corda dal catalogo del circolo";
            return;
        }

        if(stringSource === 'personal' && !personalStringDetails.trim()){
            errorMessage = "Specifica i dettagli della tua matassa personale";
            return;
        }

        try{

            // Se sceglie corda da catalogo, verifichiamo e decrementiamo subito la scorta atomicamente
            if (stringSource === 'catalog') {
                const stringDocRef = doc(db, 'stringCatalog', selectedStringId);
                const stringSnap = await getDoc(stringDocRef);
                
                if (!stringSnap.exists()) {
                    errorMessage = "La matassa selezionata non esiste più nel catalogo.";
                    return;
                }

                const stringData = stringSnap.data();
                if ((stringData.remainingJobs || 0) <= 0) {
                    errorMessage = "Spiacenti, questa corda è esaurita (0 incordature disponibili). Scegline un'altra o usa la matassa personale.";
                    return;
                }

                // Decrementa la scorta di 1
                await updateDoc(stringDocRef, {
                    remainingJobs: increment(-1)
                });
            }

            const userDocRef = doc(db, 'users', currentUser.uid);
            const userSnap = await getDoc(userDocRef);
            const profile = userSnap.exists() ? userSnap.data() : {};
            
            const fullName = profile.nome && profile.cognome ? `${profile.nome} ${profile.cognome}` : (currentUser.email || 'Socio');

            let stringInfoText = '';
            if(stringSource === 'catalog'){
                const foundString = catalog.find(s => s.id === selectedStringId);
                stringInfoText = foundString ? `${foundString.brand} ${foundString.model} (${foundString.gauge} mm)` : 'Corda da catalogo';
            } else{
                stringInfoText = `Corda Personale: ${personalStringDetails.trim()}`;
            }

            await addDoc(collection(db, 'stringingRequests'), {
                userId: currentUser.uid,
                userEmail: currentUser.email,
                userName: fullName,
                racketId: selectedRacketId,
                racketDetails: `${selectedRacket.brand} ${selectedRacket.model} (${selectedRacket.weight} g | ${selectedRacket.headSize} in²)`,
                stringSource: stringSource, //'catalog' o 'personal'
                stringId: stringSource === 'catalog' ? selectedStringId : null,
                stringDetails: stringInfoText,
                tension: tension.trim(),
                notes: notes.trim(),
                status: 'In attesa', //Stati possibili: In attesa, In lavorazione, Completata
                cancelledBy: null, //Distingue socio o incordatore
                createdAt: new Date().toISOString()
            });

            successMessage = "Richiesta di incordatura inviata con successo all'incordatore";
            setTimeout(() => successMessage = '', 3000);
            notes = '';
            personalStringDetails = '';
        } catch(err){
            console.error("Errore invio richiesta: ", err);
            errorMessage = "Errore durante l'invio della richiesta";
        }
    }

    async function handleDeleteRequest(req){
        if(!confirm("Vuoi annullare questa richiesta di incordatura?")) return;
        try{
            //Aggiorna lo stato a 'Annullata'
            await updateDoc(doc(db, 'stringingRequests', req.id), {
                status: 'Annullata',
                cancelledBy: currentUser.uid,
                updatedAt: new Date().toISOString()
            });

            //Se usava una corda del catalogo ripristina la scorta (+1)
            if (req.stringSource === 'catalog' && req.stringId) {
                await updateDoc(doc(db, 'stringCatalog', req.stringId), {
                remainingJobs: increment(1)
                });
            }
        } catch(err){
            console.error("Errore annullamento richiesta: ", err);
            errorMessage = "Impossibile annullare la richiesta";
        }
    }
</script>

<div class="surface-card stringing-req-card" style="background: #1e293b; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
    <h3 style="margin-top: 0; color: #38bdf8;">
        🏸 Richiesta Servizio Incordatura
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Seleziona la tua racchetta e scegli se utilizzare le matasse del circolo o la tua corda personale.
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

    <!-- Form di richiesta -->
    {#if availableRackets.length === 0}
        <div style="padding: 1rem; background: #0f172a; border: 1px solid #fde68a; border-radius: 6px; margin-bottom: 1rem;">
            <p style="margin: 0; color: #b45309;">
                {#if rackets.length === 0}
                    ⚠️ Prima di richiedere un'incordatura, devi registrare almeno una racchetta nel tuo <strong>Locker</strong>
                {:else}
                    Tutte le tue racchette sono attualmente in fase di incordatura ("In attesa" o "In lavorazione")
                {/if}
            </p>
        </div>
    {:else}
        <form onsubmit={handleSubmitRequest} style="background: #0f172a; padding: 1.2rem; border-radius: 6px; border: 1px solid #334155; margin-bottom: 1rem;">
            <h4 style="margin-top: 0; margin-bottom: 1rem; color: #cbd5e1;">
                Nuova Richiesta
            </h4>

            <!-- Selezione racchetta -->
            <div style="margin-bottom: 1rem; color: white;">
                <label for="racket-select" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Seleziona Racchetta:
                </label>
                <select id="racket-select" value={selectedRacketId} onchange={handleRacketChange} class="field-control" style="box-sizing: border-box; border: 1px solid #475569; background: #1e293b; color: white;">
                    {#each availableRackets as r}
                        <option value={r.id}>
                            {r.brand} {r.model} — (Piatto: {r.headSize || 'N/D'} in², Peso: {r.weight} g)
                        </option>
                    {/each}
                </select>
            </div>

            <!-- Scelta della matassa -->
            <div style="margin-bottom: 1rem; color: white;">
                <span style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Matassa:
                </span>
                <div class="action-row" style="margin-top: 0.4rem;">
                    <label style="cursor: pointer;">
                        <input type="radio" bind:group={stringSource} value="catalog"/> Scegli da catalogo del circolo
                    </label>
                    <label style="cursor: pointer;">
                        <input type="radio" bind:group={stringSource} value="personal"/> Fornisco corda personale
                    </label>
                </div>
            </div>

            <!-- Selezione matassa del circolo -->
            {#if stringSource === 'catalog'}
                <div style="margin-bottom: 1rem; color: white;">
                    <label for="string-select" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Corde del Circolo:
                    </label>
                    {#if catalog.length === 0}
                        <p style="color: #ef4444; font-size: 0.85rem; margin: 0;">
                            Nessuna corda attualmente disponibile al circolo.
                        </p>
                    {:else}
                        <select id="string-select" bind:value={selectedStringId} class="field-control" style="box-sizing: border-box; border: 1px solid #475569; background: #1e293b; color: white;">
                            {#each catalog as str}
                                <option value={str.id}>
                                    {str.brand} {str.model} — Calibro {str.gauge} mm
                                </option>
                            {/each}
                        </select>
                    {/if}
                </div>
            {:else}
                <div style="margin-bottom: 1rem; color: white;">
                    <label for="personal-string-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Dettagli Matassa Personale:
                    </label>
                    <input 
                        id="personal-string-input"
                        type="text" 
                        placeholder="Es. Luxilon ALU Power 1.25" 
                        bind:value={personalStringDetails} 
                        required 
                        style="width: 100%; padding: 0.5rem; border-radius: 4px;border: 1px solid #475569; background: #1e293b; color: white; box-sizing: border-box;"/>
                </div>
            {/if}

            <!-- Tensione e Note -->
            <div class = "tension-notes-grid">
                <div>
                    <label for="tension-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Tensione (kg):
                    </label>
                    <input id="tension-input" type="text" bind:value={tension} required style="width: 100%; padding: 0.5rem; border-radius: 4px;border: 1px solid #475569; background: #1e293b; color: white; box-sizing: border-box;" />
                </div>
                <div>
                    <label for="notes-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                        Note per l'incordatore (opzionale):
                    </label>
                    <input id="notes-input" type="text" placeholder="Es. Urgente per venerdì sera" bind:value={notes} style="width: 100%; padding: 0.5rem; border-radius: 4px;border: 1px solid #475569; background: #1e293b; color: white; box-sizing: border-box;" />
                </div>
            </div>

            <button type="submit" style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 4px; cursor: pointer; font-weight: bold;">
                Invia Richiesta di Incordatura
            </button>
        </form>
    {/if}

    <!-- Storico delle richieste del socio -->
    {#if loading}
        <p style="color: #94a3b8;">
            Caricamento storico...
        </p>
    {:else if myRequests.length === 0}
        <p style="font-style: italic; color: #94a3b8;">
            Non hai ancora inviato alcuna richiesta di incordatura.
        </p>
    {:else}
        
        <!-- Richieste ATTIVE (In attesa / In lavorazione) -->
        <div style="margin-bottom: 2rem;">
            <h4 style="color: #38bdf8; border-top: 1px solid #334155; padding-top: 2rem; margin-bottom: 1rem;">
                ⏳ Le tue richieste attive ({activeRequests.length})
            </h4>

            {#if activeRequests.length === 0}
                <p style="font-style: italic; color: #94a3b8; font-size: 0.9rem;">Non hai richieste di incordatura attive al momento.</p>
            {:else}
                <div style="display: flex; flex-direction: column; gap: 0.8rem; border-bottom: 1px solid #334155; padding-bottom: 1.5rem">
                    {#each activeRequests as req (req.id)}
                        <div style="border: 1px solid #334155; padding: 1rem; border-radius: 6px; background: #0f172a; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
                            <div>
                                <h5 style="margin: 0 0 0.3rem 0; color: white; font-size: 1rem;">
                                    {req.racketDetails}
                                </h5>
                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Corda: <strong>{req.stringDetails}</strong> | Tensione: <strong>{req.tension} kg</strong>
                                </p>
                                {#if req.createdAt}
                                    <p style="margin: 0.2rem 0; font-size: 0.85rem; color: #cbd5e1;">
                                        Inviata il: <strong>{formatDateTime(req.createdAt)}</strong>
                                    </p>
                                {/if}
                                {#if req.notes}
                                    <p style="margin: 0.2rem 0; font-size: 0.85rem; color: #cbd5e1;">
                                        Note: "{req.notes}"
                                    </p>
                                {/if}
                                <span style="display: inline-block; margin-top: 0.4rem; font-size: 0.75rem; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: bold; background: {req.status === 'In lavorazione' ? '#dbeafe' : '#fef3c7'}; color: {req.status === 'In lavorazione' ? '#1e40af' : '#92400e'};">
                                    Stato: {req.status}
                                </span>
                            </div>

                            {#if req.status === 'In attesa'}
                                <button 
                                type="button"
                                onclick={() => handleDeleteRequest(req)} 
                                style="background: #ef4444; color: white; border: none; padding: 0.4rem 0.8rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem; height: fit-content;">
                                    Annulla
                                </button>
                            {/if}
                        </div>
                    {/each}
                </div>
            {/if}
        </div>

        <!-- Lavori COMPLETATI o ANNULLATI -->
        <div>
            <h4 style="color: #38bdf8;">
                📁 Storico lavori conclusi ({completedRequests.length})
            </h4>

            {#if completedRequests.length === 0}
                <p style="font-style: italic; color: #94a3b8; font-size: 0.9rem;">
                    Nessun lavoro completato nello storico.
                </p>
            {:else}
                <div class="grid-2">
                    {#each completedRequests as req (req.id)}
                        <div style="border: 1px solid #334155; padding: 1rem; border-radius: 6px; background: #0f172a; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
                            <div>
                                <h5 style="margin: 0 0 0.3rem 0; color: white; font-size: 1rem;">
                                    {req.racketDetails}
                                </h5>
                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Corda: <strong>{req.stringDetails}</strong> | Tensione: <strong>{req.tension} kg</strong>
                                </p>
                                {#if req.createdAt}
                                    <p style="margin: 0.2rem 0; font-size: 0.85rem; color: #cbd5e1;">
                                        Inviata il: <strong>{formatDateTime(req.createdAt)}</strong>
                                    </p>
                                {/if}
                                <span style="display: inline-block; margin-top: 0.4rem; font-size: 0.75rem; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: bold; background: {req.status === 'Completata' ? '#dcfce7' : '#fee2e2'}; color: {req.status === 'Completata' ? '#166534' : '#991b1b'};">
                                    Stato: {req.status} 
                                </span>
                            </div>
                        </div>
                    {/each}
                </div>
            {/if}
        </div>

    {/if}
</div>

<style>
  .stringing-req-card {
    margin-bottom: 1.5rem;
  }

  .tension-notes-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.85rem;
    margin-bottom: 1rem;
    color: white;
  }

  @media (min-width: 640px) {
    .tension-notes-grid {
      grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      gap: 1rem;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .stringing-req-card {
      margin-bottom: 0.9rem;
    }
  }
</style>