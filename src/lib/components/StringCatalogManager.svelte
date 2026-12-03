<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, deleteDoc, updateDoc, doc, onSnapshot, query, orderBy, increment} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let catalog = $state([]);
    let brand = $state('');
    let model = $state('');
    let gauge = $state('1.25'); //Calibro corde default
    let remainingJobs = $state(15); //Numero incordature rimanenti default
    let loading = $state(true);
    let errorMessage = $state('');

    // Stato per il restock inline
    let restockingId = $state(null);
    let restockAmount = $state('10');

    let unsubscribe =  null;

    onMount(() => {
        //Sincronizzazione in real time del catalogo corde
        const q = query(collection(db, 'stringCatalog'), orderBy('brand'));

        unsubscribe = onSnapshot(q, (snapshot) => {
            let loadedItems =[];
            snapshot.forEach((docSnap) => {
                loadedItems.push({id: docSnap.id, ...docSnap.data()});
            });
            catalog = loadedItems;
            loading = false;
        }, (error) => {
            console.error("Errore caricamento catalogo corde: ", error);
            errorMessage = "Impossibile caricare il catalogo corde";
            loading = false;
        });
    });

    onDestroy(() => {
        if(unsubscribe) unsubscribe();
    });

    async function handleAddString(e){
        e.preventDefault();
        errorMessage = '';
        try{
            await addDoc(collection(db, 'stringCatalog'), {
                brand: brand.trim(),
                model: model.trim(),
                gauge: gauge.trim(),
                remainingJobs: Number(remainingJobs),
                lowStockNotified: remainingJobs <= 5,
                createdAt: new Date().toISOString()                
            });

            //Reset form
            brand = '';
            model = '';
            gauge = '1.25';
            remainingJobs = 15;
        } catch(err){
            console.error("Errore aggiunta corda: ", err);
            errorMessage = "Errore durante l'aggiunta della corda";
        }
    }

    //Modalità di restock matassa
    function startRestock(str){
        restockingId = str.id;
        restockAmount = '15'; //Restock default
    }

    function cancelRestock(){
        restockingId = null;
        restockAmount = '15';
    }

    //Aggiorna le scorte della matassa selezionata
    async function handleSaveRestock(strId){
        errorMessage = '';
        
        const qty = Number(restockAmount);
        if (isNaN(qty) || qty <= 0){
            errorMessage = "Inserisci un numero valido di incordature da aggiungere";
            return;
        }

        try{
            await updateDoc(doc(db, 'stringCatalog', strId), {
                remainingJobs: increment(qty),
                ...((remainingJobs+qty) > 5 ? {lowStockNotified: false} : {}),
                updatedAt: new Date().toISOString()
            });
            restockingId = null;
            restockAmount = '15';
        } catch(err){
            console.error("Errore durante il restock: ", err);
            errorMessage = "Impossibile aggiornare le scorte";
        }
    }

    async function handleDeleteString(id){
        errorMessage = '';

        if(!confirm("Sei sicuro di voler rimuovere questa matassa dal catalogo?")) return;
        try{
            await deleteDoc(doc(db, 'stringCatalog', id));
        } catch(err){
            console.error("Errore durante la rimozione della matassa: ", err);
            errorMessage = "Errore durante la rimozione della matassa";
        }
    }
</script>

<div class="surface-card catalog-card" style="border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
    <h3 style = "color: #38bdf8">
        📦 Catalogo Corde e Gestione Matasse (Circolo)
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Gestisci l'inventario delle matasse disponibili in negozio. Le scorte si aggiorneranno automaticamente quando completerai le richieste.
    </p>
    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    <!-- Lista delle matasse nel catalogo -->
    {#if loading}
        <p style="color: #94a3b8;">
            Caricamento catalogo in corso...
        </p>
    {:else if catalog.length === 0}
        <p style="font-style: italic; color: #94a3b8;">
            Nessuna corda presente nel catalogo del circolo.
        </p>
    {:else}
        <div class="cards-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
            {#each catalog as item (item.id)}
                <!-- Verifica se la quantità di incordatura è bassa -->
                {@const lowStock = item.remainingJobs <= 5}
                <!-- Verifica se la matassa sta venendo modificata -->
                {@const isRestocking = restockingId === item.id}

                <div style="border: 1px solid {lowStock ? '#ef4444' : '#334155'}; padding: 1rem; border-radius: 6px; background: {lowStock ? '#fef2f2' : '#0f172a'}; position: relative;">
        
                    {#if lowStock}
                        <div style="margin-bottom: 0.5rem;">
                        <span style="background: #ef4444; color: white; font-size: 0.7rem; padding: 0.2rem 0.6rem; border-radius: 4px; font-weight: bold; display: inline-block;">
                            ⚠️ Scorta Bassa
                        </span>
                        </div>
                    {/if}

                    <h4 style="margin: 0 0 0.5rem 0; font-size: 1.1rem; color: {lowStock ? '#0f172a' : 'white'}">
                        {item.brand} {item.model}
                    </h4>
                    <p style="margin: 0.2rem 0; font-size: 0.9rem; color: {lowStock ? '#0f172a' : 'white'}">
                        Calibro: <strong>{item.gauge} mm</strong>
                    </p>
                    <p style="margin: 0.2rem 0; font-size: 0.9rem; color: {lowStock ? '#0f172a' : 'white'}">
                        Incordature rimanenti: <strong>{item.remainingJobs}</strong>
                    </p>

                    {#if isRestocking}
                        <!-- Form Restock -->
                        <div style="margin-top: 0.8rem; padding: 0.6rem; border-radius: 4px; border: 1px solid #334155;">
                            <label for="restock-input-{item.id}" style="font-size: 0.8rem; font-weight: bold; display: block; margin-bottom: 0.3rem;">
                                Aggiungi incordature:
                            </label>
                            <input id="restock-input-{item.id}" type="number" min="1" bind:value={restockAmount} style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; width: 100%; padding: 0.3rem; box-sizing: border-box; margin-bottom: 0.5rem;" />
                            
                            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
                                <button 
                                type="button"
                                onclick={() => handleSaveRestock(item.id)} 
                                style="background: #10b981; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold;">
                                    Conferma Restock
                                </button>
                                <button 
                                type="button"
                                onclick={cancelRestock} 
                                style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                    Annulla
                                </button>
                            </div>
                        </div>
                    {:else}
                        <div style="margin-top: 0.8rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
                            <button 
                            type="button"
                            onclick={() => startRestock(item)} 
                            style="background: #0284c7; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem; font-weight: bold;">
                                📦 Restock
                            </button>
                            <button 
                            type="button"
                            onclick={() => handleDeleteString(item.id)} 
                            style="background: #ef4444; color: white; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                Rimuovi dal catalogo
                            </button>
                        </div>
                    {/if}
                    
                </div>
            {/each}
        </div>
    {/if}

    <!-- Form aggiunta nuova matassa -->
    <form onsubmit={handleAddString} style="background: #0f172a; padding: 1.15rem; border-radius: 6px; border: 1px solid #334155; color: #f8fafc;">
        <h4 style="margin-top: 0; margin-bottom: 0.8rem;">
            Aggiungi nuova matassa al catalogo
        </h4>
        
        <div class="grid-2" style="margin-bottom: 0.8rem;">
            <input type="text" placeholder="Marca (es. Luxilon, Babolat)" bind:value={brand} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
            <input type="text" placeholder="Modello (es. ALU Power, RPM Blast)" bind:value={model} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
        </div>

        <div class="grid-2" style="margin-bottom: 1rem;">
            <input type="text" placeholder="Calibro (es. 1.25)" bind:value={gauge} required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
            <input type="number" placeholder="Incordature stimate (default 15)" bind:value={remainingJobs} min="1" max="30" required style="background: #1e293b; color: white; border: 1px solid #475569; border-radius: 6px; padding: 0.5rem;" />
        </div>

        <button type="submit" style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 4px; cursor: pointer;">
            Aggiungi al Catalogo
        </button>
    </form>
</div>

<style>
  .catalog-card {
    margin-bottom: 1.5rem;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .catalog-card {
      margin-bottom: 0.9rem;
    }
  }
</style>