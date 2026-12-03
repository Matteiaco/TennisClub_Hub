<script>
    // @ts-nocheck
    import {auth,db} from '../../firebase.js';
    import {
        createUserWithEmailAndPassword,
        signInWithEmailAndPassword
    } from 'firebase/auth';
    import {doc,setDoc} from 'firebase/firestore';

    let isRegistering = $state(false);
    let email = $state('');
    let password = $state('');
    let nome = $state('');
    let cognome = $state('');
    let role = $state('socio'); //Default
    let fitpRank = $state('4.NC'); //Default Non Classificato
    let errorMessage = $state('');

    const fitpOptions = [
        '4.NC', '4.6', '4.5', '4.4', '4.3', '4.2', '4.1',
        '3.5', '3.4', '3.3', '3.2', '3.1',
        '2.8', '2.7', '2.6', '2.5', '2.4', '2.3', '2.2', '2.1',
        '1.20', '1.19','1.18','1.17','1.16','1.15','1.14','1.13','1.12','1.11',
        '1.10','1.9','1.8','1.7','1.6','1.5','1.4','1.3','1.2','1.1',
    ]; //Classifiche FITP

    async function handleSubmit(e){
        e.preventDefault();
        errorMessage = '';

        try{
            if(isRegistering){
                //Registrazione su Firebase Auth
                const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);

                //Salvataggio profilo e ruolo su Firestore
                await setDoc(doc(db, 'users', cred.user.uid), {
                    uid: cred.user.uid,
                    nome: nome.trim(),
                    cognome: cognome.trim(),
                    email: email.trim().toLowerCase(),
                    role: role,
                    fitpRank: role ==='socio'? fitpRank : null,
                    createdAt: new Date().toISOString()
                });
            } else{
                //Login
                await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
            }
        } catch(err){
            if(err.code === 'auth/email-already-in-use'){
                errorMessage = 'Email già registrata';
            } else if(err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential'){
                errorMessage = 'Email o password errati';
            } else if(err.code === 'auth/weak-password'){
                errorMessage = 'La password deve essere di almeno 6 caratteri';
            } else{
                errorMessage = 'Errore durante l\'autenticazione: ' + err.message;
            }
        }
    }
</script>

<div class="auth-card">
    <h2 style="margin-top: 0; margin-bottom: 1.25rem; font-size: 1.35rem; color: #f8fafc;">
        {isRegistering? 'Registrazione Nuovo Account' : 'Accedi a TennisClub Hub'}
    </h2>
    {#if errorMessage}
        <div class="alert-error">
            {errorMessage}
        </div>
    {/if}

    <form onsubmit={handleSubmit}>
        {#if isRegistering}
            <div class="name-grid" style="margin-bottom: 1rem;">
                <div>
                    <label for="auth-nome" style="display: block; margin-bottom: 0.3rem; font-size: 0.9rem;">
                        Nome:
                    </label>
                    <input id="auth-nome" type="text" placeholder="Nome" bind:value={nome} required style="width: 100%; padding: 0.6rem; border: 1px solid #475569; border-radius: 6px; box-sizing: border-box; background: #0f172a; color: white;" />
                </div>
                <div>
                    <label for="auth-cognome" style="display: block; margin-bottom: 0.3rem; font-size: 0.9rem;">
                        Cognome:
                    </label>
                    <input id="auth-cognome" type="text" placeholder="Cognome" bind:value={cognome} required style="width: 100%; padding: 0.6rem; border: 1px solid #475569; border-radius: 6px; box-sizing: border-box; background: #0f172a; color: white;" />
                </div>
            </div>

            <div style="margin-bottom: 1rem;">
                <label for="role" style="display: block; margin-bottom: 0.3rem;">
                    Tipologia Utente:
                </label>
                <select id="role" bind:value={role} style="width: 100%; padding: 0.5rem; box-sizing: border-box; border-radius: 6px; background: #0f172a; color: white; border: 1px solid #475569;">
                    <option value="socio">Socio / Giocatore</option>
                    <option value="gestore">Incordatore / Gestore Circolo</option>
                </select>
            </div>

            {#if role === 'socio'}
                <div style="margin-bottom: 1rem;">
                    <label for="fitpRank" style="display: block; margin-bottom: 0.3rem">
                        Classifica FITP: 
                    </label>
                    <select id="fitpRank" bind:value={fitpRank} style="width: 100%; padding: 0.5rem; box-sizing: border-box; border-radius: 6px; background: #0f172a; color: white; border: 1px solid #475569;">
                        {#each fitpOptions as rank}
                            <option value={rank}>{rank}</option>
                        {/each}
                    </select>
                </div>
            {/if}
        {/if}

        <div style="margin-bottom: 1rem;">
            <label for="email" style="display: block; margin-bottom: 0.3rem;">
                Email: 
            </label>

            <input
                id="email"
                type="email"
                bind:value={email}
                required
                style="width: 100%; padding: 0.5rem; box-sizing: border-box; border-radius: 6px; background: #0f172a; color: white; border: 1px solid #475569;"/>
        </div>

        <div style="margin-bottom: 1.5rem;">
            <label for="password" style="display: block; margin-bottom: 0.3rem;">
                Password: 
            </label>
            <input 
                id="password"
                type="password" 
                bind:value={password} 
                required 
                style="width: 100%; padding: 0.5rem; box-sizing: border-box; border-radius: 6px; background: #0f172a; color: white; border: 1px solid #475569;"
            />
        </div>

        <button type="submit" style="width: 100%; padding: 0.7rem; background: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 1rem;">
            {isRegistering ? 'Crea Account' : 'Accedi'}
        </button>
    </form>

    <p style="margin-top: 1rem; text-align: center;">
        {isRegistering ? 'Hai già un account?' : 'Non hai ancora un account?'}
        <button 
            type="button" 
            onclick={() => { isRegistering = !isRegistering; errorMessage = ''; }}
            style="background: none; border: none; color: #3b82f6; text-decoration: underline; cursor: pointer;">
            {isRegistering ? 'Accedi qui' : 'Registrati qui'}
        </button>
    </p>
</div>

<style>
  .auth-card {
    max-width: 420px; 
    width: 100%;
    border: 1px solid #334155;
    border-radius: 8px;
    background: #1e293b; 
    color: #f8fafc;
    margin: 0.5rem auto;
    padding: max(1.25rem, calc(env(safe-area-inset-top) + 0.5rem)) 1.15rem 1.25rem;
    box-sizing: border-box;
  }

  .name-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 0.75rem;
  }

  @media (min-width: 480px) {
    .auth-card {
      margin: 1.5rem auto;
      padding: 2rem;
    }

    .name-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-height: 520px) and (orientation: landscape) {
    .auth-card {
      margin: 0.25rem auto;
      padding: max(0.85rem, calc(env(safe-area-inset-top) + 0.25rem)) 1rem 1rem;
    }
  }
</style>