<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, deleteDoc, updateDoc, doc, onSnapshot, query, orderBy} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let courts = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    //Form aggiunta campo
    let name = $state('');
    let type = $state('Outdoor');
    let surface = $state('Terra Rossa');

    //Modifica campo
    let editingCourtId = $state(null);
    let editName = $state('');
    let editType = $state('Outdoor');
    let editSurface = $state('Terra Rossa');

    let unsubscribe = null;

    //Caricamento campi dal DB
    onMount(() => {
        const q = query(collection(db, 'courts'), orderBy('name'));
        unsubscribe = onSnapshot(q, (snapshot) => {
            let list = [];
            snapshot.forEach((docSnap) => {
                list.push({id: docSnap.id, ...docSnap.data()});
            });
            courts = list;
            loading = false;
        }, (err) => {
            console.error("Errore caricamento campi: ", err);
            errorMessage = "Impossibile caricare i campi del circolo";
            loading = false;
        });
    }); 

    onDestroy(() => {
        if(unsubscribe) unsubscribe();
    });

    async function handleAddCourt(e) {
        e.preventDefault();
        errorMessage = '';
        successMessage = '';
        
        if(!name.trim()){
            errorMessage = "Inserisci un nome per il campo";
            return;
        }

        try{
            await addDoc(collection(db, 'courts'), {
                name: name.trim(),
                type: type,
                surface: surface.trim(),
                createdAt: new Date().toISOString()
            });

            successMessage = "Campo aggiunto con successo";
            setTimeout(() => successMessage = '', 3000);
            name = '';
            type = 'Outdoor';
            surface = 'Terra Rossa';
        } catch(err){
            console.error("Errore aggiunta campo: ", err);
            errorMessage = "Impossibile aggiungere il campo: " + err.message;
        }
    }

    function startEditing(court){
        editingCourtId = court.id;
        editName = court.name;
        editType = court.type || 'Outdoor';
        editSurface = court.surface || 'Terra Rossa';
    }

    function cancelEditing(){
        editingCourtId = null;
    }

    async function handleSaveEdit(courtId) {
        errorMessage = '';
        successMessage = '';
        if(!editName.trim()){
            errorMessage = "Il nome del campo non può essere vuoto"
            return;
        }

        try{
            await updateDoc(doc(db, 'courts', courtId), {
                name: editName.trim(),
                type: editType,
                surface: editSurface.trim() || 'Terra Rossa',
                updatedAt: new Date().toISOString()
            });
            editingCourtId = null;
            successMessage = "Campo aggiornato con successo";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore aggiornamento campo: ", err);
            errorMessage = "Impossibile aggiornare il campo";
        }
    }

    async function handleDeleteCourt(courtId) {
        if(courts.length <= 1){
            alert("Impossibile eliminare l'ultimo campo rimasto: il circolo deve avere almeno un campo attivo");
            return;
        }

        if(!confirm("Sei sicuro di voler eliminare questo campo?")) return;

        try{
            await deleteDoc(doc(db, 'courts', courtId));
            successMessage = "Campo eliminato con successo";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore eliminazione campo: ",  err);
            errorMessage = "Impossibile eliminare il campo";
        }
    }
</script>

<div class="surface-card courts-manager-card" style="border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
    <h3 style = "color: #38bdf8">
        🏟️ Gestione Campi da Tennis (Direzione / Gestore)
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Aggiungi, modifica o rimuovi i campi disponibili nel circolo sportivo.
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
        <p>Caricamento campi...</p>
    {:else}
        <!-- LISTA CAMPI ESISTENTI -->
        <div class="courts-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 1rem; margin-bottom: 2rem;">
            {#each courts as court (court.id)}
                {@const isEditing = editingCourtId === court.id}

                <div style="border: 1px solid #334155; padding: 1rem; border-radius: 6px; background: #0f172a; position: relative; color: #f8fafc;">
                
                    {#if isEditing}
                        <!-- Form modifica inline -->
                        <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.8rem;">
                            <div>
                                <label for="edit-name-{court.id}" style="font-size: 0.8rem; font-weight: bold; display: block;">
                                    Nome Campo:
                                </label>
                                <input id="edit-name-{court.id}" type="text" bind:value={editName} style="width: 100%; padding: 0.4rem; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 4px; background: #1e293b; color: white; border-color: #475569;" />
                            </div>

                            <div>
                                <label for="edit-type-{court.id}" style="font-size: 0.8rem; font-weight: bold; display: block;">
                                    Tipologia:
                                </label>
                                <select id="edit-type-{court.id}" bind:value={editType} style="width: 100%; padding: 0.4rem; border: 1px solid #cbd5e1; border-radius: 4px; box-sizing: border-box; background: #1e293b; color: white; border-color: #475569;">
                                    <option value="Indoor">
                                        Indoor
                                    </option>
                                    <option value="Outdoor">
                                        Outdoor
                                    </option>
                                </select>
                            </div>

                            <div>
                                <label for="edit-surface-{court.id}" style="font-size: 0.8rem; font-weight: bold; display: block;">
                                    Superficie:
                                </label>
                                <input id="edit-surface-{court.id}" type="text" bind:value={editSurface} style="width: 100%; padding: 0.4rem; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 4px; background: #1e293b; color: white; border-color: #475569;" />
                            </div>
                        </div>

                        <div style="display: flex; gap: 0.5rem;">
                            <button type="button" onclick={() => handleSaveEdit(court.id)} style="background: #10b981; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold;">
                                Salva
                            </button>
                            <button type="button" onclick={cancelEditing} style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                Annulla
                            </button>
                        </div>
                    {:else}
                        <!-- Vista Standard -->
                        <h4 style="margin: 0 0 0.4rem 0; color: white;">
                            {court.name}
                        </h4>
                        <p style="margin: 0.2rem 0; font-size: 0.9rem;">
                            Tipologia: <strong>{court.type}</strong>
                        </p>
                        <p style="margin: 0.2rem 0; font-size: 0.9rem;">
                            Superficie: <strong>{court.surface}</strong>
                        </p>

                        <div style="margin-top: 0.8rem; display: flex; gap: 0.5rem;">
                            <button type="button" onclick={() => startEditing(court)} style="background: #0284c7; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                ✏️ Modifica
                            </button>
                            <button type="button" onclick={() => handleDeleteCourt(court.id)} style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                Elimina
                            </button>
                        </div>
                    {/if}

                </div>
            {/each}
        </div>
    {/if}

    <!-- FORM AGGIUNTA NUOVO CAMPO -->
    <form onsubmit={handleAddCourt} style="background: #0f172a; padding: 1.15rem; border-radius: 6px; border: 1px solid #334155;">
        <h4 style="margin-top: 0; margin-bottom: 0.8rem; color: white;">
            Aggiungi Nuovo Campo
        </h4>
        
        <div class = "add-court-grid">
            <div>
                <label for="new-court-name" style="display: block; font-size: 0.8rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Nome Campo:
                </label>
                <input id="new-court-name" type="text" placeholder="Es. Campo 3" bind:value={name} required style="width: 100%; padding: 0.5rem; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 4px; background: #1e293b; color: white; border-color: #475569;" />
            </div>

            <div>
                <label for="new-court-type" style="display: block; font-size: 0.8rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Tipologia:
                </label>
                <select id="new-court-type" bind:value={type} style="width: 100%; padding: 0.5rem; border: 1px solid #cbd5e1; border-radius: 4px; box-sizing: border-box; background: #1e293b; color: white; border-color: #475569;">
                    <option value="Outdoor">
                        Outdoor
                    </option>
                    <option value="Indoor">
                        Indoor
                    </option>
                </select>
            </div>

            <div>
                <label for="new-court-surface" style="display: block; font-size: 0.8rem; font-weight: bold; margin-bottom: 0.3rem;">
                    Superficie:
                </label>
                <input id="new-court-surface" type="text" placeholder="Es. Terra Rossa" bind:value={surface} required style="width: 100%; padding: 0.5rem; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 4px; background: #1e293b; color: white; border-color: #475569;" />
            </div>
        </div>

        <button type="submit" style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 4px; font-weight: bold; cursor: pointer;">
            Registra Nuovo Campo
        </button>
    </form>
</div>

<style>
  .courts-manager-card {
    margin-bottom: 1.5rem;
  }

  .add-court-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.85rem;
    margin-bottom: 1rem;
  }

  @media (min-width: 640px) {
    .add-court-grid {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
      gap: 0.8rem;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .courts-manager-card {
      margin-bottom: 0.9rem;
    }

    .courts-grid {
      gap: 0.85rem;
      margin-bottom: 1.25rem;
    }
  }
</style>