import { createInterface } from 'node:readline/promises'
import { google } from 'googleapis'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks.readonly',
]

// Remplace (ou ajoute) CLE=valeur dans le .env à la racine du dépôt, et supprime les doublons (Node et compose gardent
// la dernière occurrence : sans cela, l'ancienne valeur l'emporterait). Ne touche pas aux autres lignes.
function ecrireDansEnv(cle: string, valeur: string) {
  const fichier = resolve(import.meta.dirname, '../../.env')
  const lignes = existsSync(fichier) ? readFileSync(fichier, 'utf8').split('\n') : []
  const ligne = `${cle}=${valeur}`
  const premier = lignes.findIndex((l) => l.startsWith(`${cle}=`))
  const resultat = lignes.filter((l, i) => !l.startsWith(`${cle}=`) || i === premier)
  if (premier >= 0) resultat[resultat.findIndex((l) => l.startsWith(`${cle}=`))] = ligne
  else {
    if (resultat.length && resultat[resultat.length - 1] === '') resultat.pop()
    resultat.push(ligne, '')
  }
  writeFileSync(fichier, resultat.join('\n'), { mode: 0o600 })
  try {
    // `mode` ne joue qu'à la création : on resserre aussi les droits d'un .env qui existait déjà
    chmodSync(fichier, 0o600)
  } catch {
    console.warn("⚠️ Droits de .env non resserrés (fichier d'un autre compte ?)")
  }
  return fichier
}

async function main() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  const redirectUri = process.env.GOOGLE_REDIRECT_URI

  console.log('GOOGLE_CLIENT_ID:', clientId)
  // Le secret ne s'affiche jamais en entier (le terminal peut être partagé ou enregistré)
  console.log('GOOGLE_CLIENT_SECRET:', clientSecret ? `…${clientSecret.slice(-4)}` : undefined)
  console.log('GOOGLE_REDIRECT_URI:', redirectUri)

  if (!clientId || !clientSecret || !redirectUri) {
    console.error('Erreur : Une ou plusieurs variables d’environnement manquent.')
    process.exit(1)
  }

  const oAuth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri)

  const authUrl = oAuth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  })

  console.log('Autorise cette app en visitant cette URL :', authUrl)

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  })

  const code = await rl.question('Entre le code ici : ')
  rl.close()

  try {
    const { tokens } = await oAuth2Client.getToken(code)

    // Afficher les scopes du token
    console.log('\n=== TOKEN OBTENU ===')
    console.log('Scopes inclus:', tokens.scope || 'AUCUN!')
    console.log('Type:', tokens.token_type)
    console.log(
      'Expiration:',
      tokens.expiry_date ? new Date(tokens.expiry_date).toLocaleString() : 'N/A'
    )
    console.log('===========================\n')

    if (tokens.refresh_token) {
      try {
        const fichier = ecrireDansEnv('GOOGLE_REFRESH_TOKEN', tokens.refresh_token)
        console.log(
          `✅ GOOGLE_REFRESH_TOKEN écrit dans ${fichier} (sur le Pi : le recopier dans ~/abview/.env, puis \`docker compose -f docker-compose.prod.yml up -d\` ; un simple restart ne relit pas l'environnement)`
        )
      } catch (error) {
        // Le jeton n'est délivré qu'une fois : on le garde dans un fichier de secours plutôt que de le perdre
        const secours = resolve(import.meta.dirname, '../../.env.get-token')
        writeFileSync(secours, `GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}\n`, { mode: 0o600 })
        console.error(
          `Écriture de .env impossible (${(error as Error).message}). Jeton gardé dans ${secours} : à recopier dans .env.`
        )
      }
    } else {
      console.warn('Aucun refresh_token généré, `.env` non modifié.')
    }
  } catch (error) {
    console.error('Erreur lors de la récupération des jetons:', (error as Error).message)
    process.exit(1)
  }
}

main().catch(console.error)
