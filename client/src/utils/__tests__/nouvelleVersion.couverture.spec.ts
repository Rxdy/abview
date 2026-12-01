import { describe, it, expect } from 'vitest'
import { bundleCourant } from '../nouvelleVersion'

/** Un « document » minimal : on veut maîtriser les balises <script> vues par la détection. */
const document = (...sources: (string | null)[]) =>
  ({ querySelectorAll: () => sources.map((src) => ({ getAttribute: () => src })) }) as unknown as Document

describe('bundleCourant (cas limites)', () => {
  it('saute les scripts qui ne sont pas le fichier de code de l’app et prend le suivant', () => {
    const doc = document('/assets/vendor.js', 'https://cdn.exemple.fr/lib.js', '/assets/index-abc123.js')
    expect(bundleCourant(doc)).toBe('/assets/index-abc123.js')
  })

  it('un script sans adresse lisible est ignoré', () => {
    expect(bundleCourant(document(null, '/assets/index-xyz.js'))).toBe('/assets/index-xyz.js')
  })

  it('aucun script de l’app : null', () => {
    expect(bundleCourant(document('/assets/autre.js'))).toBeNull()
    expect(bundleCourant(document())).toBeNull()
  })
})
