/**
 * Texte brut d'une description d'événement. Google Agenda y met parfois du HTML : les balises sont retirées (les retours à la ligne
 * des <br> et des paragraphes sont gardés) et le résultat s'affiche comme du texte, jamais comme du HTML. DOMParser fabrique un
 * document inerte : ni script ni image n'y sont exécutés ou chargés.
 */
export function texteDescription(html: string | null | undefined): string {
  if (!html) return '';
  const avecSauts = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
  const document = new DOMParser().parseFromString(avecSauts, 'text/html');
  // Le texte d'un <script> ou d'un <style> n'est pas du contenu à lire : on les retire avant
  document.querySelectorAll('script, style').forEach((noeud) => noeud.remove());
  return (document.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}
