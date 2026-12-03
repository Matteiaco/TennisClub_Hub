<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, onSnapshot} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();

    let users = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');

    let unsub = null;

    //Pesi numerici per ordinare correttamente le classifiche FITP
    const rankWeights = {
        '4.NC': 0, '4.6': 1, '4.5': 2, '4.4': 3, '4.3': 4, '4.2': 5, '4.1': 6,
        '3.5': 7, '3.4': 8, '3.3': 9, '3.2': 10, '3.1': 11,
        '2.8': 12, '2.7': 13, '2.6': 14, '2.5': 15, '2.4': 16, '2.3': 17, '2.2': 18, '2.1': 19,
        '1.20': 20, '1.19': 21, '1.18': 22, '1.17': 23, '1.16': 24, '1.15': 25, '1.14': 26, '1.13': 27, '1.12': 28, '1.11': 29,
        '1.10': 30, '1.9': 31, '1.8': 32, '1.7': 33, '1.6': 34, '1.5': 35, '1.4': 36, '1.3': 37, '1.2': 38, '1.1': 39
    };

    onMount(() => {
        unsub = onSnapshot(collection(db, 'users'), (snap) => {
            let list = [];
            snap.forEach(d => {
                const data = d.data();
                //Esclude gli account gestore
                if(data.role !== 'gestore'){
                    list.push({id: d.id, ...data});
                }
            });

            //Ordinamento su classifica FITP (da 1.1 a 4.NC)
            users = list.sort((a,b) => {
                const rankA = a.fitpRank || '4.NC';
                const rankB = b.fitpRank || '4.NC';

                const weightA = rankWeights[rankA] ?? 0;
                const weightB = rankWeights[rankB] ?? 0;

                if (weightA !== weightB) {
                    return weightB - weightA;
                }

                const nameA = `${a.cognome || ''} ${a.nome || ''}`.trim();
                const nameB = `${b.cognome || ''} ${b.nome || ''}`.trim();

                return nameA.localeCompare(nameB, 'it', { sensitivity: 'base' });
            });
            loading = false;
        }, (err) => {
            console.error("Errore caricamento classifica: ", err);
            errorMessage = "Impossibile caricare la classifica del circolo";
            loading = false;
        });
    });

    onDestroy(() => {
        if(unsub) unsub();
    });
</script>

<div class="surface-card ranking-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155;">
    <h3 style="margin-top: 0; color: #38bdf8;">
        🏆 Ranking Circolo
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem; margin-bottom: 1.5rem;">
        Consulta il ranking ufficiale FITP dei soci tesserati e la tua posizione all'interno della classifica del circolo.
    </p>

    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    {#if loading}
        <p style="color: #94a3b8; text-align: center; padding: 2rem;">
            Caricamento classifica...
        </p>
    {:else if users.length === 0}
        <div style="text-align: center; padding: 3rem; background: #0f172a; border-radius: 8px; border: 1px dashed #334155;">
            <p style="color: #94a3b8; font-size: 0.95rem; margin: 0;">
                Nessun utente registrato nella classifica.
            </p>
        </div>
    {:else}
        <div class="table-scroll">
            <table class="ranking-table" style="width: 100%; border-collapse: collapse; text-align: left; font-size: 0.9rem;">
                <thead>
                    <tr style="background: #0f172a; border-bottom: 2px solid #334155; color: #cbd5e1;">
                        <th scope=col style="width: 60px; text-align: center;">
                            Pos.
                        </th>
                        <th scope=col>
                            Socio
                        </th>
                        <th scope=col>
                            Classifica FITP
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {#each users as user, index}
                        <tr style="border-bottom: 1px solid #334155; background: {user.id === currentUser?.uid ? '#172554' : 'transparent'};">
                            <td style="text-align: center; font-weight: bold; color: {index === 0 ? '#fde047' : index === 1 ? '#cbd5e1' : index === 2 ? '#fb923c' : '#94a3b8'};">
                                #{index + 1}
                            </td>
                            <td style="font-weight: 500; color: #f8fafc;">
                                {user.cognome || 'Socio'} {user.nome || ''}
                                {#if user.id === currentUser?.uid}
                                <span style="font-size: 0.75rem; background: #2563eb; color: white; padding: 0.1rem 0.4rem; border-radius: 4px; margin-left: 0.5rem;">
                                    Tu
                                </span>
                                {/if}
                            </td>
                            <td style="color: #38bdf8; font-weight: bold;">
                                {user.fitpRank || '4.NC'}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {/if}
</div>

<style>
  .ranking-card {
    margin-bottom: 1.5rem;
  }

  .ranking-table th,
  .ranking-table td {
    padding: 0.7rem 0.6rem;
  }

  @media (min-width: 640px) {
    .ranking-table th,
    .ranking-table td {
      padding: 0.8rem;
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .ranking-card {
      margin-bottom: 0.9rem;
    }

    .ranking-table th,
    .ranking-table td {
      padding: 0.5rem 0.6rem;
    }
  }
</style>