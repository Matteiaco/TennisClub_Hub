<script>
    //@ts-nocheck
    import {db} from '../../firebase.js';
    import {collection, addDoc, updateDoc, doc, onSnapshot, query, where} from 'firebase/firestore';
    import {onMount, onDestroy} from 'svelte';

    let {currentUser} = $props();

    let courts =$state([]);
    let reservations = $state([]);
    let loading = $state(true);
    let errorMessage = $state('');
    let successMessage = $state('');

    //Paginazione delle 2 settimane (0=settimana corrente, 1=settimana successiva)
    let currentWeekPage = $state(0);

    //Dati per la prenotazione
    let selectingBooking = $state(null); //{courts, date, startTime, endTime}
    let selectedDuration = $state(1); //Durata in ore (1, 2, ...)
    let reserveNote = $state('');

    //Dati per la cancellazione con motivazione
    let cancelingReservation = $state(null);
    let cancelReason = $state('');
    let cancelModalError = $state('');

    let unsubCourts = null;
    let unsubRes = null;

    onMount (() => {
        unsubCourts = onSnapshot(collection(db, 'courts'), (snap) =>{
            let list = [];
            snap.forEach(d => list.push({id: d.id, ...d.data()}));
            courts = list.sort((a,b) => a.name.localeCompare(b.name));
        }, (err) => {
            console.error("Errore caricamento campi: ", err);
            errorMessage = "Impossibile caricare i campi";
        });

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

        const existing = getReservationForSlot(court.id, dateStr, timeStr);
        if(existing){
            //Apre modale per inserire la motivazione della cancellazione
            cancelingReservation = existing;
            cancelReason = '';
            cancelModalError = '';
            return;
        }

        if(isSlotInPast(dateStr, timeStr)){
            errorMessage = "Non puoi riservare uno slot già trascorso";
            return;
        }

        if (selectedDuration === 2 && !canBookTwoHours(court.id, dateStr, timeStr)) {
            errorMessage = "Non è possibile riservare 2 ore consecutive a partire da questo slot. Verrà selezionata automaticamente 1 ora.";
            selectedDuration = 1;
        }

        selectingBooking = {
            court,
            date: dateStr,
            timeSlot: timeStr
        };
        selectedDuration= 1;
        reserveNote = '';
    }

    async function confirmManagerCancelReservation(){
        if(!cancelingReservation) return;
        cancelModalError = '';

        //Se è la prenotazione di un socio chiede una motivazione per la notifica push
        if(!cancelingReservation.isManagerReserved && !cancelReason.trim()){
            cancelModalError = "Inserisci una motivazione da inviare al socio.";
            return;
        }

        try{
            await updateDoc(doc(db, 'reservations', cancelingReservation.id), {
                status: 'annullata',
                cancelledBy: 'gestore',
                cancellationReason: cancelReason.trim() || 'Annullata dalla direzione',
                cancelledAt: new Date().toISOString()
            });

            successMessage = "Prenotazione cancellata con successo";
            setTimeout(() => successMessage = '', 3000);
            cancelingReservation = null;
            cancelReason = '';
        } catch(err){
            console.error("Errore cancellazione: ", err);
            cancelModalError = "Impossibile cancellare la prenotazione";
        }
    }

    async function confirmManagerReservation(){
        if(!selectingBooking) return;
        errorMessage = '';
        successMessage = '';

        if(!reserveNote.trim()){
            errorMessage = "Specifica un motivo per la prenotazione";
            return;
        }

        try{
            const startTimeHour = parseInt(selectingBooking.timeSlot.split(':')[0]);
            for (let i = 0; i < selectedDuration; i++) {
                const h = startTimeHour + i;
                const slotStr = `${h.toString().padStart(2, '0')}:00`;
                
                const conflict = getReservationForSlot(selectingBooking.court.id, selectingBooking.date, slotStr);
                if(conflict){
                    throw new Error(`Lo slot delle ${slotStr} risulta già occupato`);
                }

                if (!timeSlots.includes(slotStr)) {
                    throw new Error(`Lo slot delle ${slotStr} è fuori dall'orario di apertura del circolo`);
                }

                if (isSlotInPast(selectingBooking.date, slotStr)) {
                    throw new Error(`Lo slot delle ${slotStr} è già trascorso e non è prenotabile`);
                }

                const nextH = h + 1;
                const endSlotStr = `${nextH.toString().padStart(2, '0')}:00`;
                
                await addDoc(collection(db, 'reservations') , {
                    userId: currentUser.uid,
                    userEmail: currentUser.email,
                    userName: `${reserveNote.trim()}`, // Nota del gestore (es. Corso, Torneo, Manutenzione)
                    isManagerReserved: true, // Flag identificativo per le ore bloccate dalla direzione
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

            successMessage = "Campo riservato con successo";
            setTimeout(() => successMessage = '', 3000);
            selectingBooking = null;
        } catch(err){
            console.error("Errore prenotazione gestore: ", err);
            errorMessage = "Errore: " + err.message;
        }
    }
</script>

<div class="surface-card manager-booking-card" style="background: #1e293b; color: white; border-radius: 8px; border: 1px solid #334155;">
    <h3 style="margin-top: 0; color: #38bdf8;">
        📅 Tabellone Prenotazioni & Blocco Campi (Direzione)
    </h3>
    <p style="color: #94a3b8; font-size: 0.9rem;">
        Visualizza la disponibilità, riserva slot per scopi interni (corsi, tornei) o cancella prenotazioni esistenti.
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
        <p style="color: #94a3b8;">
            Caricamento tabellone...
        </p>
    {:else if courts.length === 0}
        <p style="color: #f87171;">
            Nessun campo presente nel sistema.
        </p>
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
            style="background: {currentWeekPage === 1 ? '#2563eb' : '#1e293b'}; color: white; border: 1px solid #334155; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 0.85rem; flex: 1 1 200px; min-width: 0; max-width: 100%;">
                📅 Seconda Settimana (+7 giorni)
            </button>
        </div>

        <!-- TABELLA CAMPI -->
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
                    <table class="booking-table" style="width: 100%; border-collapse: collapse; text-align: center; font-size: 0.85rem; table-layout: fixed; min-width: 720px;">
                        <thead>
                            <tr style="background: #1e293b; border-bottom: 2px solid #334155; color: #cbd5e1;">
                                <th class="sticky-col" style="padding: 0.6rem; border-right: 1px solid #334155; width: 80px;">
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
                                    <td class="sticky-col" style="padding: 0.6rem; font-weight: bold; background: #1e293b; color: #94a3b8; border-right: 1px solid #334155;">
                                        {timeStr}
                                    </td>

                                    {#each displayedDays as day}
                                        {@const reservation = getReservationForSlot(court.id, day.dateString, timeStr)}
                                        {@const isPast = isSlotInPast(day.dateString, timeStr)}

                                        <td style="border-right: 1px solid #1e293b; background: {reservation ? (reservation.isManagerReserved ? '#451a03' : '#451a1a') : (isPast ? '#0f172a' : '#064e3b')}; cursor: {reservation || isPast ? 'default' : 'pointer'};">
                                            {#if reservation}
                                                <div style="font-size: 0.75rem; color: {reservation.isManagerReserved ? '#fde047' : '#fca5a5'}; font-weight: bold; padding: 0.2rem;">
                                                    {reservation.userName}
                                                    <button 
                                                    type="button" 
                                                    onclick={() => handleCellClick(court, day.dateString, timeStr)} 
                                                    style="display: block; margin: 0.3rem auto 0 auto; background: #ef4444; color: white; border: none; padding: 0.15rem 0.4rem; border-radius: 3px; font-size: 0.65rem; cursor: pointer;"
                                                    title="Cancella prenotazione">
                                                        ✖ Cancella
                                                    </button>
                                                </div>
                                            {:else if isPast}
                                                <!-- Slot già passato -->
                                            {:else}
                                                <button 
                                                type="button"
                                                onclick={() => handleCellClick(court, day.dateString, timeStr)}
                                                style="display: block; width: 100%; height: 100%; min-height: 38px; margin: 0; padding: 0.2rem; background: transparent; border: none; color: #6ee7b7; font-weight: bold; cursor: pointer; font-size: 0.75rem; box-sizing: border-box;"
                                                title="Clicca per riservare campo">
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
        
        <!-- PRENOTAZIONE GESTORE -->
        {#if selectingBooking}
            <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 1rem; overflow-y: auto; box-sizing: border-box;">
                <div style="background: #1e293b; color: white; padding: 1.25rem; border-radius: 8px; width: 420px; max-width: 90%; box-shadow: 0 4px 12px rgba(0,0,0,0.5); border: 1px solid #334155; max-height: calc(100dvh - 2rem); overflow-y: auto; box-sizing: border-box;">
                    <h4 style="margin-top: 0; color: #38bdf8;">
                        Riserva Campo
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

                    <div style="margin-bottom: 1rem;">
                        <label for="reserve-note-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Motivo / Nota (es. Corso, Torneo, Manutenzione):
                        </label>
                        <input 
                        id="reserve-note-input"
                        type="text" 
                        bind:value={reserveNote} 
                        placeholder="Es. Corso di Tennis"
                        style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;"/>
                    </div>

                    <div style="margin-bottom: 1.5rem;">
                        <label for="reserve-duration-select" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Durata:
                        </label>
                        <select id="reserve-duration-select" bind:value={selectedDuration} style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box;">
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
                        style="background: #475569; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer;">
                            Annulla
                        </button>
                        <button 
                        type="button" 
                        onclick={confirmManagerReservation} 
                        style="background: #2563eb; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; font-weight: bold; cursor: pointer;">
                            Conferma Prenotazione
                        </button>
                    </div>
                </div>
            </div>
        {/if}

        <!-- CANCELLAZIONE PRENOTAZIONE -->
        {#if cancelingReservation}
            <div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 1rem; overflow-y: auto; box-sizing: border-box;">
                <div style="background: #1e293b; color: white; padding: 1.25rem; border-radius: 8px; width: 420px; max-width: 90%; box-shadow: 0 4px 12px rgba(0,0,0,0.5); border: 1px solid #334155; max-height: calc(100dvh - 2rem); overflow-y: auto; box-sizing: border-box;">
                    <h4 style="margin-top: 0; color: #f87171;">
                        ✖ Cancella Prenotazione
                    </h4>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem;">
                        {cancelingReservation.isManagerReserved ? 'Blocco interno:' : 'Socio:'} 
                        <strong>{cancelingReservation.userName}</strong>
                    </p>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem;">
                        Campo: <strong>{cancelingReservation.courtName}</strong>
                    </p>
                    <p style="margin: 0.4rem 0; font-size: 0.95rem; margin-bottom: 1.2rem;">
                        Data e Ora: <strong>{formatDateToItalian(cancelingReservation.date)} alle {cancelingReservation.timeSlot}</strong>
                    </p>

                    {#if cancelModalError}
                        <div style="color: #fca5a5; margin-bottom: 1rem; padding: 0.5rem; background: #451a1a; border-radius: 4px; font-size: 0.85rem;">
                            {cancelModalError}
                        </div>
                    {/if}

                    <div style="margin-bottom: 1.5rem;">
                        <label for="cancel-reason-input" style="display: block; font-size: 0.85rem; font-weight: bold; margin-bottom: 0.3rem;">
                            Motivo della cancellazione {cancelingReservation.isManagerReserved ? '(opzionale)' : '(verrà inviato al socio)'}:
                        </label>
                        <textarea 
                            id="cancel-reason-input"
                            rows="3"
                            bind:value={cancelReason} 
                            placeholder="Es. Campo impraticabile per pioggia, Manutenzione urgente..."
                            style="width: 100%; padding: 0.5rem; border-radius: 4px; border: 1px solid #475569; background: #0f172a; color: white; box-sizing: border-box; font-family: inherit; resize: vertical;"
                        ></textarea>
                    </div>

                    <div style="display: flex; gap: 1rem; justify-content: flex-end; flex-wrap: wrap;">
                        <button 
                            type="button" 
                            onclick={() => { cancelingReservation = null; cancelReason = ''; }} 
                            style="background: #475569; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; cursor: pointer;">
                            Chiudi
                        </button>
                        <button 
                            type="button" 
                            onclick={confirmManagerCancelReservation} 
                            style="background: #ef4444; color: white; border: none; padding: 0.5rem 1rem; border-radius: 4px; font-weight: bold; cursor: pointer;">
                            Conferma Cancellazione
                        </button>
                    </div>
                </div>
            </div>
        {/if}
    {/if}
</div>

<style>
  .manager-booking-card {
    margin-bottom: 1.5rem;
  }

  .booking-table {
    min-width: 720px;
  }

  .sticky-col {
    position: sticky;
    left: 0;
    z-index: 2;
    background: #1e293b;
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .manager-booking-card {
      margin-bottom: 0.9rem;
    }

    .booking-table th,
    .booking-table td {
      padding-top: 0.35rem;
      padding-bottom: 0.35rem;
    }
  }
</style>