export function czytajPgm(bufor) {
  let indeks = 0

  function pominBialeIKomentarze() {
    while (indeks < bufor.length) {
      const bajt = bufor[indeks]
      if (bajt === 35) {
        while (indeks < bufor.length && bufor[indeks] !== 10) indeks += 1
        continue
      }
      if (bajt === 32 || bajt === 9 || bajt === 10 || bajt === 13) {
        indeks += 1
        continue
      }
      break
    }
  }

  function token() {
    pominBialeIKomentarze()
    const start = indeks
    while (indeks < bufor.length && bufor[indeks] > 32) indeks += 1
    return bufor.toString('ascii', start, indeks)
  }

  const magia = token()
  if (magia !== 'P5') throw new Error(`To nie jest PGM P5: ${magia}`)
  const szerokosc = Number(token())
  const wysokosc = Number(token())
  const maksimum = Number(token())
  if (!Number.isInteger(szerokosc) || !Number.isInteger(wysokosc) || maksimum !== 255) {
    throw new Error('Niespodziewany nagłówek PGM.')
  }
  if (bufor[indeks] === 10 || bufor[indeks] === 13 || bufor[indeks] === 32 || bufor[indeks] === 9) indeks += 1

  const ile = szerokosc * wysokosc
  if (indeks + ile > bufor.length) throw new Error('PGM jest ucięty.')
  const piksele = new Uint8Array(ile)
  piksele.set(bufor.subarray(indeks, indeks + ile))
  return { piksele, szerokosc, wysokosc }
}
