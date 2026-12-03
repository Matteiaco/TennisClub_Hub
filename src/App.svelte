<script>
  //@ts-nocheck
  import {auth, db} from './firebase.js';
  import {onAuthStateChanged} from 'firebase/auth';
  import {doc, getDoc} from 'firebase/firestore';
  import {onMount} from 'svelte';

  import Auth from './lib/components/Auth.svelte';
  import MemberHome from './lib/components/MemberHome.svelte';
  import ManagerHome from './lib/components/ManagerHome.svelte';
   
  let currentUser = $state(null);
  let isManager = $state(false);
  let loadingAuth = $state(true);

  onMount(() => {
    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if(user){
        //Controllo se utente è gestore
        try{
          loadingAuth = true;
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if(userDoc.exists()){
            isManager = userDoc.data().role === 'gestore';
          }
        } catch(err){
          isManager = false;
        }
      } else{
        isManager = false;
      }
      loadingAuth = false;
    });
  });
</script>

<main class="app-shell" style="font-family: sans-serif; background: #0f172a; min-height: 100dvh; overflow-x: clip;">
  {#if loadingAuth}
    <p style="text-align: center; color: #94a3b8;">
      Caricamento applicazione...
    </p>
  {:else if !currentUser}
    <Auth/>
  {:else if isManager}
    <ManagerHome {currentUser}/>
  {:else}
    <MemberHome {currentUser}/>
  {/if}
</main>

<style>
  .app-shell {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    padding: max(1.5rem, calc(env(safe-area-inset-top) + 0.75rem)) 1rem
      max(1.5rem, calc(env(safe-area-inset-bottom) + 0.75rem));
    box-sizing: border-box;
  }

  :global(body) {
    margin: 0;
    background: #0f172a;
    -webkit-text-size-adjust: 100%;
  }

  @media (min-width: 768px) {
    .app-shell {
      padding: 2rem 1.5rem;
    }
  }

  @media (max-height: 500px) and (orientation: landscape) {
      .app-shell {
      padding: max(0.75rem, env(safe-area-inset-top)) 1rem
        max(0.75rem, env(safe-area-inset-bottom));
    }
  }
</style>