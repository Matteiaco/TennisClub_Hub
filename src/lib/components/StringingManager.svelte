<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, doc, updateDoc, onSnapshot, query, increment} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();

    let requests = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');

    let unsubscribe = null;

    onMount(() => {
        //Sincronizzazione di tutte le richieste di incordatura
        const q = query(collection(db, 'stringingRequests'));

        unsubscribe = onSnapshot(q, (snapshot) => {
            let loaded = [];
            snapshot.forEach((docSnap) => {
                loaded.push({id: docSnap.id, ...docSnap.data()});
            });
            //Ordina le richieste per data di creazione (dalla più vecchia alla più recente)
            requests = loaded.sort((a,b) => new Date(a.createdAt) - new Date(b.createdAt));
            loading = false;
        }, (error) => {
            console.error("Errore caricamento richieste gestore: ", error);
            errorMessage = "Impossibile caricare le richieste d'incordatura";
            loading = false;
        });
    });

    onDestroy(() => {
        if(unsubscribe) unsubscribe();
    });

    //Lavori attivi (In attesa o In lavorazione)
    let activeRequests = $derived(
        requests
        .filter(r => r.status === 'In attesa' || r.status === 'In lavorazione')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    );

    //Lavori completati
    let completedRequests = $derived(
        requests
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

    //Gestione avanzamento stato incordatura
    async function handleUpdateStatus(req, nextStatus){
        errorMessage = '';

        try{
            //Aggiorna lo stato della richiesta
            await updateDoc(doc(db, 'stringingRequests', req.id), {
                status: nextStatus,
                updatedAt: new Date().toISOString()
            });
        } catch(err){
            console.error("Errore aggiornamento stato: ", err);
            errorMessage = "Impossibile aggiornare lo stato del lavoro";
        }
    }

    //Annullamento della richiesta da parte del gestore
    async function handleDeleteByManager(req){
        errorMessage = '';

        if(!confirm("Vuoi annullare questa richiesta di incordatura?")) return;
        try{
            await updateDoc(doc(db, 'stringingRequests', req.id), {
                status: 'Annullata',
                updatedAt: new Date().toISOString(),
                cancelledBy: currentUser.uid
            });

            //Ripristina il numero di incorddature rimanenti per la matassa del catalogo
            if(req.stringSource === 'catalog' && req.stringId){
                await updateDoc(doc(db, 'stringCatalog', req.stringId), {
                    remainingJobs: increment(1)
                });
            }
        } catch(err){
            console.error("Errore annullamento richiesta da gestore: ", err);
            errorMessage = "Impossibile annullare la richiesta";
        }
    }
</script>

<div class="surface-card stringing-manager-card" style="border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
    <h3 style = "color: #38bdf8">
        🛠️ Gestione Richieste Incordatura (Incordatore)
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Gestisci le racchette consegnate dai soci, aggiorna lo stato dei lavori ed evadi le incordature.
    </p>

    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    {#if loading}
        <p style="color: #94a3b8;">
            Caricamento richieste in corso...
        </p>
    {:else if requests.length === 0}
        <p style="font-style: italic; color: #94a3b8;">
            Nessuna richiesta di incordatura presente al momento.
        </p>
    {:else}
        <!-- LAVORI ATTIVI (In attesa / In lavorazione) -->
        <div style="margin-bottom: 2rem;">
            <h4 style="color: white; border-bottom: 1px solid #334155; padding-bottom: 0.4rem; margin-bottom: 1rem;">
                ⏳ Lavori in Coda / Attivi ({activeRequests.length})
            </h4>

            {#if activeRequests.length === 0}
                <p style="font-style: italic; color: #94a3b8; font-size: 0.9rem;">
                    Nessuna richiesta attiva in coda al momento.
                </p>
            {:else}
                <div style="display: flex; flex-direction: column; gap: 1rem;">
                    {#each activeRequests as req (req.id)}
                        <div style="background: #0f172a; border: 1px solid #334155; padding: 1.2rem; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
                        
                            <div style="flex: 1; min-width: 250px;">
                                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.4rem;">
                                    <h5 style="margin: 0; color: #f8fafc; font-size: 1.05rem;">
                                        {req.racketDetails}
                                    </h5>
                                    <span style="font-size: 0.75rem; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: bold; background: {req.status === 'In lavorazione' ? '#dbeafe' : '#fef3c7'}; color: {req.status === 'In lavorazione' ? '#1e40af' : '#92400e'};">
                                        {req.status}
                                    </span>
                                </div>

                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Socio: <strong>{req.userName || req.userEmail}</strong>
                                </p>
                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Corda: <strong>{req.stringDetails}</strong> | Tensione: <strong>{req.tension} kg</strong>
                                </p>
                                
                                {#if req.createdAt}
                                    <p style="margin: 0.2rem 0; font-size: 0.85rem; color: #94a3b8;">
                                        Inviata il: <strong>{formatDateTime(req.createdAt)}</strong>
                                    </p>
                                {/if}

                                {#if req.notes}
                                    <p style="margin: 0.3rem 0 0 0; font-size: 0.85rem; color: #94a3b8; font-style: italic;">
                                        Note socio: "{req.notes}"
                                    </p>
                                {/if}
                            </div>

                            <!-- Pulsanti avanzamento stato -->
                            <div style="display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap;">
                                {#if req.status === 'In attesa'}
                                    <button 
                                    type="button"
                                    onclick={() => handleUpdateStatus(req, 'In lavorazione')} 
                                    style="background: #3b82f6; color: white; border: none; padding: 0.5rem 0.9rem; border-radius: 4px; cursor: pointer; font-size: 0.85rem; font-weight: bold;">
                                        Inizia Incordatura
                                    </button>
                                    <button 
                                    type="button"
                                    onclick={() => handleDeleteByManager(req)} 
                                    style="background: #ef4444; color: white; border: none; padding: 0.5rem 0.9rem; border-radius: 4px; cursor: pointer; font-size: 0.85rem;">
                                        Annulla
                                    </button>
                                {:else if req.status === 'In lavorazione'}
                                    <button 
                                    type="button"
                                    onclick={() => handleUpdateStatus(req, 'Completata')} 
                                    style="background: #10b981; color: white; border: none; padding: 0.5rem 0.9rem; border-radius: 4px; cursor: pointer; font-size: 0.85rem; font-weight: bold;">
                                        Segna come Completata ✓
                                    </button>
                                    <button 
                                    type="button"
                                    onclick={() => handleDeleteByManager(req)} 
                                    style="background: #ef4444; color: white; border: none; padding: 0.5rem 0.9rem; border-radius: 4px; cursor: pointer; font-size: 0.85rem;">
                                        Annulla
                                    </button>
                                {/if}
                            </div>

                        </div>
                    {/each}
                </div>
            {/if}
        </div>

        <!-- STORICO LAVORI COMPLETATI -->
        <div>
            <h4 style="color: white; border-bottom: 1px solid #334155; padding-bottom: 0.4rem; margin-bottom: 1rem;">
                📁 Storico Lavori Conclusi ({completedRequests.length})
            </h4>

            {#if completedRequests.length === 0}
                <p style="font-style: italic; color: #94a3b8; font-size: 0.9rem;">
                    Nessun lavoro completato nello storico.
                </p>
            {:else}
                <div class="grid-2">
                    {#each completedRequests as req (req.id)}
                        <div style="background: #0f172a; border: 1px solid #334155; padding: 1.2rem; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;">
                            
                            <div style="flex: 1; min-width: 250px;">
                                <div style="display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.4rem;">
                                    <h5 style="margin: 0; color: #f8fafc; font-size: 1.05rem;">
                                        {req.racketDetails}
                                    </h5>
                                    <span style="font-size: 0.75rem; padding: 0.2rem 0.5rem; border-radius: 4px; font-weight: bold; background: {req.status === 'Completata' ? '#dcfce7' : '#fee2e2'}; color: {req.status === 'Completata' ? '#166534' : '#991b1b'};">
                                        {req.status}
                                    </span>
                                </div>

                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Socio: <strong>{req.userName || req.userEmail}</strong>
                                </p>
                                <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                    Corda: <strong>{req.stringDetails}</strong> | Tensione: <strong>{req.tension} kg</strong>
                                </p>
                                
                                {#if req.createdAt}
                                    <p style="margin: 0.2rem 0; font-size: 0.85rem; color: #94a3b8;">
                                        Inviata il: <strong>{formatDateTime(req.createdAt)}</strong>
                                    </p>
                                {/if}
                            </div>
                        </div>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}
</div>

<style>
  .stringing-manager-card {
    margin-bottom: 1.5rem;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .stringing-manager-card {
      margin-bottom: 0.9rem;
    }
  }
</style>