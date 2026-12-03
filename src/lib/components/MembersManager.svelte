<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, doc, updateDoc, onSnapshot} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let users = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    //Filtri e ordinamento
    let searchQuery = $state('');
    let sortBy = $state('rank-desc'); //rank-desc, rank-asc, name, surname

    let unsub = null;

    const fitpOptions = [
        '4.NC', '4.6', '4.5', '4.4', '4.3', '4.2', '4.1',
        '3.5', '3.4', '3.3', '3.2', '3.1',
        '2.8', '2.7', '2.6', '2.5', '2.4', '2.3', '2.2', '2.1',
        '1.20', '1.19','1.18','1.17','1.16','1.15','1.14','1.13','1.12','1.11',
        '1.10','1.9','1.8','1.7','1.6','1.5','1.4','1.3','1.2','1.1',
    ]; //Classifiche FITP

    //Pesi numerici per ordinare correttamente le classifiche FITP
    const rankWeights = {
        '4.NC': 0, '4.6': 1, '4.5': 2, '4.4': 3, '4.3': 4, '4.2': 5, '4.1': 6,
        '3.5': 7, '3.4': 8, '3.3': 9, '3.2': 10, '3.1': 11,
        '2.8': 12, '2.7': 13, '2.6': 14, '2.5': 15, '2.4': 16, '2.3': 17, '2.2': 18, '2.1': 19,
        '1.20': 20, '1.19': 21,'1.18': 22,'1.17': 23,'1.16': 24,'1.15': 25,'1.14': 26,'1.13': 27,'1.12': 28,'1.11': 29,
        '1.10': 30,'1.9': 31,'1.8': 32,'1.7': 33,'1.6': 34,'1.5': 35,'1.4': 36,'1.3': 37,'1.2': 38,'1.1': 39
    };

    onMount(() => {

        unsub = onSnapshot(collection(db, 'users'), (snap) =>{
            let list = [];
            snap.forEach(d => {
                const data = d.data();
                //Esclude gli account 'gestore'
                if(data.role !== 'gestore'){
                    list.push({id: d.id, ...data});
                }
            });
            users = list;
            loading = false;
        }, (err) => {
            console.error("Errore caricamento soci: ", err);
            errorMessage = "Impossibile caricare l'elenco soci";
            loading = false;
        });
    });

    onDestroy(() => {
        if(unsub) unsub();
    });

    //Filtro per ricerca e ordinamento
    let filteredAndSortedUsers = $derived(
        users
            .filter(u => {
                const query = searchQuery.toLowerCase().trim();
                if(!query) return true;
                const fullName = `${u.nome || ''} ${u.cognome || ''}`.toLowerCase();
                return fullName.includes(query);
            })
            .sort((a,b) => {
                if(sortBy === 'name'){ //Ordine alfabetico per nome
                    return (a.nome || '').localeCompare(b.nome || '', 'it');
                }
                if(sortBy === 'surname'){ //Ordine alfabetico per cognome
                    return (a.cognome || '').localeCompare(b.cognome || '', 'it');
                }

                const weightA = rankWeights[a.fitpRank || '4.NC'] ?? 0;
                const weightB = rankWeights[b.fitpRank || '4.NC'] ?? 0;

                if(sortBy === 'rank-asc'){ //Ordinamento crescente per classifica FITP
                    if(weightA !== weightB) return weightA - weightB;
                    return (a.cognome || '').localeCompare(b.cognome || '', 'it');
                } else{ //Ordinamento decrescente per classifica FITP
                    if(weightA !== weightB) return weightB - weightA;
                    return (a.cognome || '').localeCompare(b.cognome || '', 'it');
                }
            })
    );

    async function handleRankChange(userId, newRank){
        errorMessage = '';
        successMessage = '';

        try{
            await updateDoc(doc(db, 'users', userId), {
                fitpRank: newRank
            });
            successMessage = "Classifica FITP aggiornata con successo";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore aggiornamento classifica: ", err);
            errorMessage = "Impossibile aggiornare la classifica del socio";
        }
    }
</script>

<div class="surface-card members-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155;">

    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; flex-wrap: wrap; gap: 1rem;">
        <div>
            <h3 style="margin: 0; color: #38bdf8;">
                👥 Gestione Anagrafica & Classifiche Soci
            </h3>
            <p style="color: #94a3b8; font-size: 0.9rem; margin: 0.2rem 0 0 0;">
                Cerca i soci, filtra la lista e aggiorna direttamente la loro classifica FITP.
            </p>
        </div>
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

    <!-- BARRA DI RICERCA E ORDINAMENTO -->
    <div class="action-row" style="display: flex; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap;">
        <div style="flex: 1 1 200px; min-width: 0;">
            <label for="member-search-input" style="display: block; font-size: 0.8rem; color: #94a3b8; margin-bottom: 0.3rem;">
                Cerca socio per nome o cognome:
            </label>
            <input 
            class="field-control"
            id="member-search-input"
            type="text" 
            bind:value={searchQuery} 
            placeholder="Es. Mario Rossi..." 
            style="border: 1px solid #475569;"/>
        </div>

        <div style="flex: 1 1 200px; min-width: 0;">
            <label for="member-sort-select" style="display: block; font-size: 0.8rem; color: #94a3b8; margin-bottom: 0.3rem;">
                Ordina per:
            </label>
            <select 
            class="field-control"
            id="member-sort-select"
            bind:value={sortBy} 
            style="border: 1px solid #475569;">
                <option value="rank-asc">Classifica FITP (Crescente)</option>
                <option value="rank-desc">Classifica FITP (Decrescente)</option>
                <option value="surname">Cognome (A-Z)</option>
                <option value="name">Nome (A-Z)</option>
            </select>
        </div>
    </div>

    <!-- TABELLA SOCI -->
    {#if loading}
        <p style="color: #94a3b8; text-align: center; padding: 2rem;">
            Caricamento soci...
        </p>
    {:else if filteredAndSortedUsers.length === 0}
        <div style="text-align: center; padding: 3rem; background: #0f172a; border-radius: 8px; border: 1px dashed #334155;">
            <p style="color: #94a3b8; font-size: 0.95rem; margin: 0;">
                Nessun socio trovato con i criteri di ricerca inseriti.
            </p>
        </div>
    {:else}
        <div class="table-scroll">
            <table class = "members-table" style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.9rem;">
                <thead>
                    <tr style="background: #0f172a; border-bottom: 2px solid #334155; color: #cbd5e1;">
                        <th>Socio</th>
                        <th>Email</th>
                        <th>Modifica Classifica FITP</th>
                    </tr>
                </thead>
                <tbody>
                    {#each filteredAndSortedUsers as user (user.id)}
                        <tr style="border-bottom: 1px solid #334155;">
                            <td style="font-weight: 500; color: #f8fafc;">
                                {user.cognome || ''} {user.nome || 'Socio'}
                            </td>
                            <td style="color: #94a3b8; font-size: 0.85rem;">
                                {user.email || 'N/D'}
                            </td>
                            <td>
                                <select 
                                value={user.fitpRank || '4.NC'}
                                onchange={(e) => handleRankChange(user.id, e.target.value)}
                                style="padding: 0.4rem 0.6rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: #38bdf8; font-weight: bold; cursor: pointer;">
                                    {#each fitpOptions as rank}
                                        <option value={rank}>{rank}</option>
                                    {/each}
                                </select>
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}

</div>

<style>
  .members-card {
    margin-bottom: 1.5rem;
  }

  .members-table {
    min-width: 460px;
  }

  .members-table th,
  .members-table td {
    padding: 0.7rem 0.6rem;
  }

  @media (min-width: 640px) {
    .members-table th,
    .members-table td {
      padding: 0.8rem;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .members-card {
      margin-bottom: 0.9rem;
    }

    .members-table th,
    .members-table td {
      padding: 0.5rem 0.6rem;
    }
  }
</style>