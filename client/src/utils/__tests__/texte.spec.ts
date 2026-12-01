import { describe, it, expect, afterEach } from 'vitest'
import { texteDescription } from '../texte'

describe('texteDescription', () => {
  afterEach(() => {
    delete (window as any).__xss
  })

  it('rend un texte simple tel quel', () => {
    expect(texteDescription('Apporter le gâteau')).toBe('Apporter le gâteau')
  })

  it('garde les retours à la ligne des <br> et des paragraphes', () => {
    expect(texteDescription('Ligne 1<br>Ligne 2<br/>Ligne 3')).toBe('Ligne 1\nLigne 2\nLigne 3')
    expect(texteDescription('<p>Un</p><p>Deux</p>')).toBe('Un\nDeux')
  })

  it('retire les balises sans jamais exécuter de script ni charger d’image', () => {
    const resultat = texteDescription(
      'Bonjour<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><b>gras</b>'
    )
    expect(resultat).toBe('Bonjourgras')
    expect((window as any).__xss).toBeUndefined()
  })

  it('une balise échappée reste du texte inerte', () => {
    expect(texteDescription('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('<script>alert(1)</script>')
  })

  it('gère l’absence de description', () => {
    expect(texteDescription(undefined)).toBe('')
    expect(texteDescription(null)).toBe('')
    expect(texteDescription('')).toBe('')
  })
})
