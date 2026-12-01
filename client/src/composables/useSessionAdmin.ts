import { ref, type Ref } from 'vue'

export const CLE_JETON = 'abview-jeton-admin'

const lireJeton = () => {
  try {
    return sessionStorage.getItem(CLE_JETON) ?? ''
  } catch {
    return ''
  }
}

/**
 * Le jeton d'administration de la session de navigation : saisi une fois, gardé tant que l'onglet reste ouvert,
 * demandé avant toute écriture sur le serveur. `message` reçoit la consigne quand le jeton manque.
 */
export function useSessionAdmin(message: Ref<string>) {
  const jeton = ref(lireJeton())
  const reglageJeton = ref(false)

  const garderJeton = () => {
    try {
      sessionStorage.setItem(CLE_JETON, jeton.value)
    } catch {
      /* navigation privée : le jeton reste en mémoire pour la session */
    }
  }

  /** Vrai si un jeton est saisi ; sinon ouvre le réglage du jeton et dit quoi faire. */
  function exigerJeton(): boolean {
    if (jeton.value) return true
    reglageJeton.value = true
    message.value = 'Saisissez le jeton d’administration pour enregistrer.'
    return false
  }

  return { jeton, reglageJeton, garderJeton, exigerJeton }
}
