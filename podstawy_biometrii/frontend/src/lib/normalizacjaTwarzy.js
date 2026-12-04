import { doSkaliSzarosci } from './grayscale.js'

export const bokTwarzy = 100

export function skalujDwuliniowo(piksele, szerokosc, wysokosc, celSzerokosc, celWysokosc) {
  if (szerokosc === celSzerokosc && wysokosc === celWysokosc) return piksele.slice()

  const wynik = new Uint8Array(celSzerokosc * celWysokosc)
  const skalaX = szerokosc / celSzerokosc
  const skalaY = wysokosc / celWysokosc

  for (let y = 0; y < celWysokosc; y++) {
    const zrodloY = (y + 0.5) * skalaY - 0.5
    const y0 = Math.max(0, Math.floor(zrodloY))
    const y1 = Math.min(wysokosc - 1, y0 + 1)
    const wagaY = Math.min(1, Math.max(0, zrodloY - y0))
    for (let x = 0; x < celSzerokosc; x++) {
      const zrodloX = (x + 0.5) * skalaX - 0.5
      const x0 = Math.max(0, Math.floor(zrodloX))
      const x1 = Math.min(szerokosc - 1, x0 + 1)
      const wagaX = Math.min(1, Math.max(0, zrodloX - x0))
      const p00 = piksele[y0 * szerokosc + x0]
      const p10 = piksele[y0 * szerokosc + x1]
      const p01 = piksele[y1 * szerokosc + x0]
      const p11 = piksele[y1 * szerokosc + x1]
      const gorny = p00 + (p10 - p00) * wagaX
      const dolny = p01 + (p11 - p01) * wagaX
      wynik[y * celSzerokosc + x] = Math.round(gorny + (dolny - gorny) * wagaY)
    }
  }

  return wynik
}

export function znormalizujTwarz(daneObrazu) {
  const szare = doSkaliSzarosci(daneObrazu)
  return skalujDwuliniowo(szare, daneObrazu.width, daneObrazu.height, bokTwarzy, bokTwarzy)
}

export function namalujSzaryObraz(plotno, piksele, szerokosc, wysokosc) {
  plotno.width = szerokosc
  plotno.height = wysokosc
  const kontekst = plotno.getContext('2d')
  const obraz = kontekst.createImageData(szerokosc, wysokosc)
  const bajty = obraz.data
  for (let i = 0; i < piksele.length; i++) {
    const j = i * 4
    const wartosc = piksele[i]
    bajty[j] = wartosc
    bajty[j + 1] = wartosc
    bajty[j + 2] = wartosc
    bajty[j + 3] = 255
  }
  kontekst.putImageData(obraz, 0, 0)
}
