<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, deleteDoc, doc, onSnapshot, query, orderBy, getDoc} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser, isManager = false} = $props();

    let announcements = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');
    

    let fullName = $state('');

    //Tab attiva: 'club' (Annunci Circolo) o 'member' (Annunci Soci)
    let activeTab = $state('club');

    //Stato per nuovo annuncio
    let showModal = $state(false);
    let newTitle = $state('');
    let newContent = $state('');
    let newType = $state('club'); //'club' o 'member'

    //Sezione per i commenti
    let commentsMap = $state({}); //Stato per i commenti: { [announcementId]: [listaCommenti] }
    let commentInputs = $state({}); //Testo digitato nel box commenti per ciascun annuncio: { [announcementId]: "testo..." }
    let openComments = $state({}); //Visibilità box commenti per ciascun annuncio: { [announcementId]: true/false }

    let commentUnsubs = {};
    let unsub = null;

    onMount(async () => {
        if(!isManager){
            newType = 'member';
        }

        //Recupera nome e cognome da Firestore
        if(currentUser?.uid){
            try{
                const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
                if(userSnap.exists()){
                    const profile = userSnap.data();
                    if(profile.nome && profile.cognome){
                        fullName = `${profile.nome} ${profile.cognome}`;
                    }
                }
            } catch(err){
                console.warn("Impossibile recuperare il nome utente: ", err);
            }
        }

        // Fallback in caso il profilo non abbia ancora nome/cognome impostati
        if (!fullName) {
            fullName = currentUser.email.split('@')[0];
        }

        const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
        unsub = onSnapshot(q, (snap) => {
            let list = [];
            snap.forEach(d => {
                const data = {id: d.id, ...d.data()};
                list.push(data);

                //Attiva il listener dei commenti per gli annunci dei soci
                if(data.type === 'member' && !commentUnsubs[d.id]){
                    subscribeToComments(d.id);
                }
            });
            announcements = list;
            loading = false;
        }, (err) => {
            console.error("Errore caricamento bacheca: ", err);
            errorMessage = "Impossibile caricare la bacheca";
            loading = false;
        });
    });

    function subscribeToComments(announcementId){
        const qComments = query(collection(db, 'announcements', announcementId, 'comments'), orderBy('createdAt', 'asc'));
        commentUnsubs[announcementId] = onSnapshot(qComments, (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            commentsMap = {...commentsMap, [announcementId]: list};
        });
    }

    onDestroy(() => {
        if (unsub) unsub();
        Object.values(commentUnsubs).forEach(fn => fn());
    });

    //Filtra annunci in base alla tab attiva
    let filteredAnnouncements = $derived(
        announcements.filter(a => a.type === activeTab)
    );

    function toggleComments(announcementId){
        openComments = {
            ...openComments,
            [announcementId]: !openComments[announcementId]
        };
    }

    function openNewModal(){
        errorMessage = '';
        successMessage = '';
        newTitle = '';
        newContent = '';
        newType = isManager ? activeTab : 'member'; //Se gestore lascia scegliere altrimenti forza 'member'
        showModal = true;
    }

    async function handleCreateAnnouncement(e){
        e.preventDefault();
        errorMessage = '';
        successMessage = '';

        if(!newTitle.trim() || !newContent.trim()){
            errorMessage = "Compila tutti i campi obbligatori";
            return;
        }

        try{
            await addDoc(collection(db, 'announcements'), {
                title: newTitle.trim(),
                content: newContent.trim(),
                type: isManager ? newType : 'member', //I soci possono pubblicare solo nella bacheca soci
                authorId: currentUser.uid,
                authorName: isManager  ? 'Direzione Circolo': fullName,
                createdAt: new Date().toISOString()
            });
            successMessage = "Annuncio pubblicato con successo";
            setTimeout(() => successMessage = '', 3000);
            showModal = false;
        } catch(err){
            console.error("Errore pubblicazione annuncio: ", err);
            errorMessage = "Impossibile pubblicare l'annuncio";
        }
    }

    async function handleDelete(announcement){
        //Il gestore può eliminare tutto, il socio solo i propri annunci
        if(!isManager && announcement.authorId !== currentUser.uid) return;

        if(!confirm("Sei sicuro di voler eliminare questo annuncio?")) return;

        try{
            await deleteDoc(doc(db, 'announcements', announcement.id));
            successMessage = "Annuncio eliminato";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore eliminazione annuncio: ", err);
            errorMessage = "Impossibile eliminare l'annuncio";
        }
    }

    async function handleAddComment(e, announcementId){
        e.preventDefault();
        const text = (commentInputs[announcementId] || '').trim();
        if(!text) return;

        try{
            await addDoc(collection(db, 'announcements', announcementId, 'comments'), {
                authorId: currentUser.uid,
                authorName: isManager ? 'Direzione Circolo' : fullName,
                text: text,
                createdAt: new Date().toISOString()
            });
            //Svuota l'input e mantiene aperta la sezione commenti
            commentInputs = {...commentInputs, [announcementId]: ''};
            openComments = {...openComments, [announcementId]: true};
        } catch(err){
            console.error("Errore invio commento: ", err);
            errorMessage = "Impossibile inviare il commento";
        }
    }

    async function handleDeleteComment(announcementId, comment){
        if(!isManager && comment.authorId !== currentUser.uid) return;
        if(!confirm("Eliminare questo commento?")) return;

        try{
            await deleteDoc(doc(db, 'announcements', announcementId, 'comments', comment.id));
        } catch(err){
            console.error("Errore eliminazione commento: ", err);
            errorMessage = "Impossibile eliminare il commento";
        }
    }
</script>

<div class="surface-card bulletin-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
        <div>
            <h3 style="margin: 0; color: #38bdf8;">
                📌 Bacheca Annunci & Circolo
            </h3>
            <p style="color: #94a3b8; font-size: 0.9rem; margin: 0.2rem 0 0 0;">
                Rimani aggiornato sulle comunicazioni ufficiali e trova compagni di allenamento.
            </p>
        </div>
        <button 
        type="button" 
        onclick={openNewModal}
        style="background: #2563eb; color: white; border: none; padding: 0.6rem 1.2rem; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 0.85rem;">
            ➕ Pubblica Annuncio
        </button>
    </div>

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

    <!-- SELETTORE TAB -->
    <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 1.25rem; border-bottom: 1px solid #334155; padding-bottom: 0.8rem;">
        <button 
        type="button"
        onclick={() => activeTab = 'club'}
        style="background: {activeTab === 'club' ? '#2563eb' : '#0f172a'}; color: white; border: 1px solid #334155; padding: 0.5rem 1rem; border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
            📢 Annunci del Circolo
        </button>
        <button 
        type="button"
        onclick={() => activeTab = 'member'}
        style="background: {activeTab === 'member' ? '#2563eb' : '#0f172a'}; color: white; border: 1px solid #334155; padding: 0.5rem 1rem; border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 0.85rem;">
            👥 Annunci Soci
        </button>
    </div>

    <!-- LISTA ANNUNCI -->
    {#if loading}
        <p style="color: #94a3b8; text-align: center; padding: 2rem;">
            Caricamento bacheca...
        </p>
    {:else if filteredAnnouncements.length === 0}
        <div style="text-align: center; padding: 3rem; background: #0f172a; border-radius: 8px; border: 1px dashed #334155;">
            <p style="color: #94a3b8; font-size: 0.95rem; margin: 0;">
                Nessun annuncio presente in questa sezione.
            </p>
        </div>
    {:else}
        <div style="display: flex; flex-direction: column; gap: 1rem;">
            {#each filteredAnnouncements as item (item.id)}
                {@const itemComments = commentsMap[item.id] || []} 
                <div style="background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 1.2rem; position: relative;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem; flex-wrap: wrap; gap: 0.5rem;">
                        <h4 style="margin: 0; color: white; font-size: 1.05rem;">
                            {item.title}
                        </h4>
                        <span style="display: flex; font-size: 0.75rem; background: #1e293b; color: #94a3b8; padding: 0.2rem 0.5rem; border-radius: 4px; border: 1px solid #334155; flex-wrap: wrap; gap: 0.5rem;">
                            {new Date(item.createdAt).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </span>
                    </div>

                    <p style="color: #cbd5e1; font-size: 0.9rem; margin: 0.5rem 0 1rem 0; line-height: 1.4; white-space: pre-wrap;">
                        {item.content}
                    </p>

                    <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid #1e293b; padding-top: 0.8rem; font-size: 0.8rem; color: #94a3b8; flex-wrap: wrap; gap: 0.5rem;">
                        <span>
                            Autore: <strong style="color: #e2e8f0;">{item.authorName}</strong>
                        </span>

                        <div style="display: flex; gap: 0.5rem; align-items: center;">
                            {#if item.type === 'member'}
                                <button 
                                    type="button"
                                    onclick={() => toggleComments(item.id)}
                                    style="background: #1e293b; color: #38bdf8; border: 1px solid #334155; padding: 0.25rem 0.6rem; border-radius: 4px; font-size: 0.75rem; cursor: pointer;">
                                    💬 Commenti ({itemComments.length})
                                </button>
                            {/if}

                            {#if isManager || item.authorId === currentUser.uid}
                                <button 
                                type="button"
                                onclick={() => handleDelete(item)}
                                style="background: #7f1d1d; color: #fca5a5; border: none; padding: 0.25rem 0.6rem; border-radius: 4px; font-size: 0.75rem; cursor: pointer;">
                                    🗑️ Elimina
                                </button>
                            {/if}
                        </div>
                    </div>

                    <!-- SEZIONE COMMENTI (solo per Annunci Soci) -->
                    {#if item.type === 'member' && openComments[item.id]}
                        <div style="margin-top: 1rem; padding-top: 0.8rem; border-top: 1px dashed #334155;">
                            {#if itemComments.length === 0}
                                <p style="color: #64748b; font-size: 0.8rem; margin: 0 0 0.8rem 0;">
                                    Nessun commento ancora. Scrivi il primo messaggio!
                                </p>
                            {:else}
                                <div style="display: flex; flex-direction: column; gap: 0.5rem; margin-bottom: 0.8rem;">
                                    {#each itemComments as c (c.id)}
                                        <div style="background: #1e293b; padding: 0.6rem 0.8rem; border-radius: 6px; font-size: 0.85rem; border: 1px solid #334155;">
                                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.25rem;">
                                                <strong style="color: {c.authorName === 'Direzione Circolo' ? '#fbbf24' : '#38bdf8'}; font-size: 0.8rem;">
                                                    {c.authorName}
                                                </strong>
                                                <div style="display: flex; align-items: center; gap: 0.5rem;">
                                                    <span style="font-size: 0.7rem; color: #64748b;">
                                                        {new Date(c.createdAt).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' })} - {new Date(c.createdAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}
                                                    </span>
                                                    {#if isManager || c.authorId === currentUser.uid}
                                                        <button 
                                                        type="button"
                                                        onclick={() => handleDeleteComment(item.id, c)}
                                                        title="Elimina commento"
                                                        style="background: transparent; border: none; color: #f87171; cursor: pointer; font-size: 0.75rem; padding: 0;">
                                                            ✖ Elimina commento
                                                        </button>
                                                    {/if}
                                                </div>
                                            </div>
                                            <p style="margin: 0; color: #e2e8f0; white-space: pre-wrap;">
                                                {c.text}
                                            </p>
                                        </div>
                                    {/each}
                                </div>
                            {/if}

                            <!-- FORM INSERIMENTO NUOVO COMMENTO -->
                            <form onsubmit={(e) => handleAddComment(e, item.id)} style="display: flex; gap: 0.5rem;">
                                <input 
                                    type="text"
                                    bind:value={commentInputs[item.id]}
                                    placeholder="Scrivi una risposta..."
                                    style="flex: 1; min-width: 0; padding: 0.45rem 0.7rem; border-radius: 4px; border: 1px solid #475569; background: #1e293b; color: white; font-size: 0.85rem;"
                                />
                                <button 
                                    type="submit"
                                    style="background: #2563eb; color: white; border: none; padding: 0.45rem 0.9rem; border-radius: 4px; font-weight: bold; font-size: 0.8rem; cursor: pointer;">
                                    Invia
                                </button>
                            </form>
                        </div>
                    {/if}

                </div>
            {/each}
        </div>
    {/if}

    <!-- CREAZIONE ANNUNCIO -->
    {#if showModal}
        <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 1rem; overflow-y: auto; box-sizing: border-box;">
            <div style="background: #1e293b; color: white; padding: 2rem; border-radius: 8px; width: 450px; max-width: 90%; box-shadow: 0 4px 12px rgba(0,0,0,0.5); border: 1px solid #334155; max-height: calc(100dvh - 2rem); overflow-y: auto; box-sizing: border-box;">
                <h4 style="margin-top: 0; color: #38bdf8;">
                    ✍️ Pubblica Nuovo Annuncio
                </h4>

                <form onsubmit={handleCreateAnnouncement}>
                    {#if isManager}
                        <div style="margin-bottom: 1rem;">
                            <label for="board-type-select" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                                Destinazione Bacheca:
                            </label>
                            <select id="board-type-select" bind:value={newType} style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white;">
                                <option value="club">
                                    📢 Annunci del Circolo
                                </option>
                                <option value="member">
                                    👥 Annunci Soci
                                </option>
                            </select>
                        </div>
                    {/if}

                    <div style="margin-bottom: 1rem;">
                        <label for="announcement-title-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Titolo:
                        </label>
                        <input 
                        id="announcement-title-input"
                        type="text" 
                        bind:value={newTitle} 
                        placeholder="Es. Chiusura campi per manutenzione" 
                        style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;"
                        required/>
                    </div>

                    <div style="margin-bottom: 1.5rem;">
                        <label for="announcement-content-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Contenuto:
                        </label>
                        <textarea 
                        id="announcement-content-input"
                        bind:value={newContent} 
                        placeholder="Scrivi qui i dettagli dell'annuncio..." 
                        rows="4"
                        style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box; resize: vertical;"
                        required>
                        </textarea>
                    </div>

                    <div style="display: flex; gap: 1rem; justify-content: flex-end;">
                        <button 
                        type="button" 
                        onclick={() => showModal = false} 
                        style="background: #475569; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer;">
                            Annulla
                        </button>
                        <button 
                        type="submit" 
                        style="background: #2563eb; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; font-weight: bold; cursor: pointer;">
                            Pubblica
                        </button>
                    </div>
                </form>
            </div>
        </div>
    {/if}
</div>

<style>
  .bulletin-card {
    margin-bottom: 1.5rem;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .bulletin-card {
      margin-bottom: 0.9rem;
    }
  }
</style>