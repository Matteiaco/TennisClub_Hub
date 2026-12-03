<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, doc, getDoc, onSnapshot, query, where, updateDoc} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();

    let courts = $state([]);
    let reservations = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    //Paginazione delle 2 settimane (0=settimana corrente, 1=settimana successiva)
    let currentWeekPage = $state(0);

    //Dati per la prenotazione
    let selectingBooking = $state(null); //{courts, date, startTime, endTime}
    let selectedDuration = $state(1); //Durata in ore (1, 2, ...)

    let unsubCourts = null;
    let unsubRes = null;

    onMount(() => {
        //Visualizza i campi esistenti
        unsubCourts = onSnapshot(collection(db, 'courts'), (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            courts = list.sort((a,b) => a.name.localeCompare(b.name));
        }, (err) => {
            console.error("Errore caricamento campi: ", err);
            errorMessage = "Impossibile caricare i campi da tennis";
        });

        //Visualizza tutte le prenotazioni confermate
        const qReservations = query(collection(db, 'reservations'), where('status', '==', 'confermata'));
        unsubRes = onSnapshot(qReservations, (snap) => {
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            reservations = list;
            loading = false;
        }, (err) => {
            console.error("Errore caricamento prenotazioni: ", err);
            errorMessage = "Impossibile caricare le prenotazioni";
            loading = false;
        });
    });

    onDestroy(() => {
        if(unsubCourts) unsubCourts();
        if(unsubRes) unsubRes();
    });

    // Converte una data 'YYYY-MM-DD' in 'DD/MM/YYYY' per la visualizzazione
    function formatDateToItalian(dateStr) {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length !== 3) return dateStr;
        const [year, month, day] = parts;
        return `${day}/${month}/${year}`;
    }

    // Costruisce un oggetto Date locale a partire da 'YYYY-MM-DD' e 'HH:mm'
    function parseLocalDateTime(dateStr, timeStr) {
        if (!dateStr || !timeStr) return new Date(NaN);
        const [year, month, day] = dateStr.split('-').map(Number);
        const [hours, minutes] = timeStr.split(':').map(Number);
        return new Date(year, month - 1, day, hours || 0, minutes || 0, 0);
    }

    //Genera 14 giorni a partire da oggi
    let daysList = $derived.by(() => {
        let days = [];
        let today = new Date();
        for (let i = 0; i < 14; i++){
            const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            const dateString = `${year}-${month}-${day}`;
            const label = d.toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: '2-digit' });
            days.push({ dateString, label, index: i });
        }
        return days;
    });

    let displayedDays = $derived.by(() => {
        return currentWeekPage === 0 ? daysList.slice(0,7) : daysList.slice(7, 14);
    });

    const timeSlots = [
        "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", 
        "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00"
    ];

    //Verifica se lo slot è passato rispetto all'ora attuale
    function isSlotInPast(dateStr, timeStr){
        const slotDateTime = parseLocalDateTime(dateStr, timeStr);
        return slotDateTime <= new Date();
    }

    //Verifica se lo slot è già prenotato
    function getReservationForSlot(courtId, dateStr, timeStr){
        return reservations.find(r => r.courtId === courtId && r.date === dateStr && r.timeSlot === timeStr);
    }

    //Verifica se è possibile prenotare due ore consecutive a partire dallo slot selezionato (per non eccedere l'orario di chiusura del circolo o prenotazioni già esistenti)
    function canBookTwoHours(courtId, dateStr, startTimeStr) {
        const startHour = parseInt(startTimeStr.split(':')[0], 10);
        const nextSlotStr = `${String(startHour + 1).padStart(2, '0')}:00`;

        //L'ora successiva deve esistere nell'orario di apertura del circolo
        if (!timeSlots.includes(nextSlotStr)) {
            return false;
        }

        //L'ora successiva non deve essere già passata
        if (isSlotInPast(dateStr, nextSlotStr)) {
            return false;
        }

        //L'ora successiva non deve essere già prenotata
        if (getReservationForSlot(courtId, dateStr, nextSlotStr)) {
            return false;
        }

        return true;
    }

    function handleCellClick(court, dateStr, timeStr){
        errorMessage = '';
        successMessage = '';

        //Se l'utente ha selezionato 2 ore ma non è possibile prenotare 2 ore consecutive, riduci a 1 ora
        if (selectedDuration === 2 && !canBookTwoHours(court.id, dateStr, timeStr)) {
            errorMessage = "Non è possibile prenotare 2 ore consecutive a partire da questo slot. Verrà selezionata automaticamente 1 ora.";
            selectedDuration = 1;
        }

        selectingBooking = {
            court,
            date: dateStr,
            timeSlot: timeStr
        };
        selectedDuration= 1;
    }

    async function confirmBooking() {
        if(!selectingBooking) return;
        errorMessage = '';
        successMessage = '';

        try{
            // Recupera nome e cognome reali del socio dalla collezione 'users'
            let fullName = currentUser.email || 'Socio';
            try {
                const userDocRef = doc(db, 'users', currentUser.uid);
                const userSnap = await getDoc(userDocRef);
                if (userSnap.exists()) {
                    const profile = userSnap.data();
                    if (profile.nome && profile.cognome) {
                        fullName = `${profile.nome} ${profile.cognome}`;
                    }
                }
            } catch (profileErr) {
                console.warn("Impossibile leggere il profilo utente:", profileErr);
            }
            const startTimeHour = parseInt(selectingBooking.timeSlot.split(':')[0]);

            for(let i = 0; i < selectedDuration; i++){
                const h = startTimeHour + i;
                const slotStr = `${h.toString().padStart(2, '0')}:00`;

                //Controllo se slot è passato
                if(isSlotInPast(selectingBooking.date, slotStr)){
                    throw new Error(`Lo slot delle ${slotStr} è già trascorso e non è prenotabile`);
                }

                //Controllo se slot è già prenotato
                const conflict = getReservationForSlot(selectingBooking.court.id, selectingBooking.date, slotStr);
                if(conflict){
                    throw new Error(`Lo slot delle ${slotStr} è stato occupato da un altro utente`);
                }

                //Controllo se slot è valido (dentro l'orario di apertura del circolo)
                if (!timeSlots.includes(slotStr)) {
                    throw new Error(`Lo slot delle ${slotStr} è fuori dall'orario di apertura del circolo`);
                }

                const nextH = h + 1;
                const endSlotStr = `${nextH.toString().padStart(2, '0')}:00`;

                await addDoc(collection(db, 'reservations'), {
                    userId: currentUser.uid,
                    userEmail: currentUser.email,
                    userName: fullName,
                    courtId: selectingBooking.court.id,
                    courtName: selectingBooking.court.name,
                    date: selectingBooking.date,
                    timeSlot: slotStr,
                    endTime: endSlotStr,
                    status: 'confermata',
                    cancelledBy: null,
                    cancellationReason: null,
                    reminderSent: false,
                    createdAt: new Date().toISOString()
                });
            }

            successMessage = "Prenotazione effettuata con successo";
            setTimeout(() => successMessage = '', 3000);
            selectingBooking = null;
        } catch(err){
            console.error("Errore prenotazione: ", err);
            errorMessage = "Errore: " + err.message;
        }
    }

    async function cancelReservation(resId){
        if(!confirm("Vuoi cancellare questa prenotazione?")) return;

        try{
            await updateDoc(doc(db, 'reservations', resId), {
                status: 'annullata',
                cancelledBy: 'socio',
                updatedAt: new Date().toISOString()
            });
            successMessage = "Prenotazione cancellata con successo";
            setTimeout(() => successMessage = '', 3000);
        } catch(err){
            console.error("Errore cancellazione: ", err);
            errorMessage = "Impossibile cancellare la prenotazione";
        }
    }

    let myReservations = $derived(
        reservations
            .filter(r => {
                if (r.userId !== currentUser?.uid) return false;

                const endSlot = r.endTime || `${(parseInt(r.timeSlot.split(':')[0], 10) + 1).toString().padStart(2, '0')}:00`;
                const endDateTime = parseLocalDateTime(r.date, endSlot);

                return endDateTime > new Date();
            })
            .sort((a, b) => parseLocalDateTime(a.date, a.timeSlot) - parseLocalDateTime(b.date, b.timeSlot))
    );
</script>

<div class="surface-card booking-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155;">
    <h3 style="margin-top: 0; color: #38bdf8;">
        🎾 Prenotazione Campi da Tennis
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Seleziona un campo e uno slot orario disponibile nei prossimi 14 giorni.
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
        <p>
            Caricamento campi e disponibilità...
        </p>
    {:else if courts.length === 0}
        <div style="padding: 1.5rem; background: #0f172a; border: 1px solid #fde68a; border-radius: 6px; text-align: center;">
            <p style="margin: 0; color: #1e293b; font-weight: bold;">
                ⚠️ Nessun campo da tennis registrato nel circolo. Il gestore deve prima configurare almeno un campo.
            </p>
        </div>
    {:else}
        <!-- Controlli Paginazione 2 Settimane -->
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 1.5rem; background: #0f172a; padding: 0.8rem; border-radius: 6px; border: 1px solid #334155; flex-wrap: wrap; gap: 0.6rem; width: 100%; box-sizing: border-box;">
            <button 
            type="button" 
            onclick={() => currentWeekPage = 0} 
            style="background: {currentWeekPage === 0 ? '#2563eb' : '#1e293b'}; color: white; border: 1px solid #334155; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; flex: 1 1 200px; min-width: 0; max-width: 100%;">
                📅 Prima Settimana (Oggi + 6 giorni)
            </button>
            <button 
            type="button" 
            onclick={() => currentWeekPage = 1} 
            style="background: {currentWeekPage === 1 ? '#2563eb' : '#1e293b'}; color: white; border: 1px solid #334155; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; flex: 1 1 200px;min-width: 0; max-width: 100%;">
                📅 Seconda Settimana (+7 giorni)
            </button>
        </div>

        <!-- TABELLE PER OGNI CAMPO -->
        {#each courts as court (court.id)}
            <div style="margin-bottom: 2.5rem; border: 1px solid #334155; border-radius: 8px; overflow: hidden; background: #0f172a;">
                <div style="background: #334155; color: white; padding: 0.8rem 1rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.4rem;">
                    <h4 style="margin: 0; font-size: 1.1rem;">
                        🏟️ {court.name} 
                        <span style="font-size: 0.85rem; font-weight: normal; opacity: 0.8;">
                            ({court.type} — {court.surface})
                        </span>
                    </h4>
                </div>

                <div class="table-scroll">
                    <table class="booking-table" style="width: 100%; border-collapse: collapse; text-align: center; font-size: 0.85rem; min-width: 680px;">
                        <thead>
                            <tr style="background: #1e293b; border-bottom: 2px solid #334155; color: #cbd5e1;">
                                <th class = "sticky-col" style="padding: 0.6rem; border-right: 1px solid #334155; width: 80px;">
                                    Orario
                                </th>
                                {#each displayedDays as day}
                                    <th style="padding: 0.6rem; border-right: 1px solid #334155; min-width: 100px;">
                                        {day.label}
                                    </th>
                                {/each}
                            </tr>
                        </thead>
                        <tbody>
                            {#each timeSlots as timeStr}
                                <tr style="border-bottom: 1px solid #1e293b;">
                                    <td class = "sticky-col" style="padding: 0.6rem; font-weight: bold; background: #1e293b; color: #94a3b8; border-right: 1px solid #334155;">
                                        {timeStr}
                                    </td>
                                    
                                    {#each displayedDays as day}
                                        {@const reservation = getReservationForSlot(court.id, day.dateString, timeStr)}
                                        {@const isMyRes = reservation && reservation.userId === currentUser?.uid}
                                        {@const isPast = isSlotInPast(day.dateString, timeStr)}

                                        <td style=" border-right: 1px solid #1e293b; background: {!isPast ? (reservation ? (isMyRes ? '#1d4ed8' : '#451a03') : '#064e3b') : '#0f172a'}; cursor: {reservation || isPast ? 'default' : 'pointer'};">
                                            {#if reservation}
                                                <div style="font-size: 0.75rem; color: {isMyRes ? '#f8fafc' : '#fca5a5'}; font-weight: bold; padding: 0.2rem;">
                                                    {isMyRes ? 'Tua Prenotazione' : 'Occupato'}
                                                    <div style="font-weight: normal; font-size: 0.7rem; color: #93c5fd;">
                                                        {isMyRes ? reservation.userName : null}
                                                    </div>
                                                </div>
                                            {:else if isPast}
                                                    <!-- Slot già passato-->
                                            {:else}
                                                <button 
                                                type="button"
                                                onclick={() => handleCellClick(court, day.dateString, timeStr)}
                                                style="display: block; width: 100%; height: 100%; min-height: 38px; margin: 0; padding: 0.2rem; background: transparent; border: none; color: #6ee7b7; font-weight: bold; cursor: pointer; font-size: 0.75rem; box-sizing: border-box;"
                                                title="Clicca per prenotare">
                                                    Libero ✓
                                                </button>
                                            {/if}
                                        </td>
                                    {/each}
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                </div>
            </div>
        {/each}

        <!-- CONFERMA PRENOTAZIONE -->
        {#if selectingBooking}
            <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 1rem; overflow-y: auto; box-sizing: border-box;">
                <div style="background: #1e293b; padding: 2rem; border-radius: 8px; width: 400px; max-width: 90%; box-shadow: 0 4px 6px rgba(0,0,0,0.1); max-height: calc(100dvh - 2rem); overflow-y: auto; box-sizing: border-box; color: white;">
                    <h4 style="margin-top: 0; color: #38bdf8;">
                        Conferma Prenotazione Campo
                    </h4>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem;">
                        Campo: <strong>{selectingBooking.court.name}</strong>
                    </p>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem;">
                        Data: <strong>{formatDateToItalian(selectingBooking.date)}</strong>
                    </p>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem; margin-bottom: 1.2rem;">
                        Orario Inizio: <strong>{selectingBooking.timeSlot}</strong>
                    </p>

                    <div style="margin-bottom: 1.5rem;">
                        <label for="duration-select-modal" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Durata:
                        </label>
                        <select id="duration-select-modal" bind:value={selectedDuration} style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;">
                            <option value={1}>
                                1 ora ({selectingBooking.timeSlot} - {parseInt(selectingBooking.timeSlot)+1}:00)
                            </option>
                            <option value={2} disabled={!canBookTwoHours(selectingBooking.court.id, selectingBooking.date, selectingBooking.timeSlot)}>
                                2 ore consecutive ({selectingBooking.timeSlot} - {parseInt(selectingBooking.timeSlot)+2}:00)
                            </option>
                        </select>
                    </div>

                    <div style="display: flex; gap: 1rem; justify-content: flex-end; flex-wrap: wrap;">
                        <button 
                        type="button" 
                        onclick={() => selectingBooking = null} 
                        style="background: #64748b; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer;">
                            Annulla
                        </button>
                        <button 
                        type="button" 
                        onclick={confirmBooking} 
                        style="background: #2563eb; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; font-weight: bold; cursor: pointer;">
                            Conferma Prenotazione
                        </button>
                    </div>
                </div>
            </div>
        {/if}
        <!-- LE MIE PRENOTAZIONI ATTIVE -->
        <div style="margin-top: 2rem; background: #1e293b; padding: 1.15rem; border-top: 1px solid #334155;">
            <h4 style="margin-top: 0; color: white;">
                📋 Le tue prenotazioni attive ({myReservations.length})
            </h4>
            
            {#if myReservations.length === 0}
                <p style="font-style: italic; color: #94a3b8; font-size: 0.9rem;">
                    Non hai prenotazioni attive nei prossimi giorni.
                </p>
            {:else}
                <div class = "cards-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; margin-top: 1rem;">
                    {#each myReservations as res (res.id)}
                        <div style="background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 1.2rem; position: relative;">
                            <h5 style="margin: 0 0 0.4rem 0; color: white; font-size: 1rem;">
                                {res.courtName}
                            </h5>
                            <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                Data: <strong>{formatDateToItalian(res.date)}</strong>
                            </p>
                            <p style="margin: 0.2rem 0; font-size: 0.9rem; color: #cbd5e1;">
                                Orario: <strong>{res.timeSlot} - {res.endTime || '10:00'}</strong>
                            </p>
                            
                            <button 
                            type="button"
                            onclick={() => cancelReservation(res.id)} 
                            style="margin-top: 0.8rem; background: #7f1d1d; color: #fca5a5; border: none; padding: 0.3rem 0.6rem; border-radius: 4px; cursor: pointer; font-size: 0.8rem;">
                                Cancella Prenotazione
                            </button>
                        </div>
                    {/each}
                </div>
            {/if}
        </div>

    {/if}
</div>

<style>
  .booking-card {
    margin-bottom: 1.5rem;
  }

  .booking-table {
    min-width: 680px;
  }

  .sticky-col {
    position: sticky;
    left: 0;
    z-index: 2;
    background: #1e293b;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .booking-card {
      margin-bottom: 0.9rem;
    }

    .booking-table th,
    .booking-table td {
      padding-top: 0.35rem;
      padding-bottom: 0.35rem;
    }
  }
</style>