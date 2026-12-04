const przesuniecieX = [-1, 0, 1, 1, 1, 0, -1, -1]
const przesuniecieY = [-1, -1, -1, 0, 1, 1, 1, 0]

export function kodLbp(piksele, szerokosc, x, y) {
  const srodek = piksele[y * szerokosc + x]
  let kod = 0
  for (let i = 0; i < 8; i++) {
    const sasiad = piksele[(y + przesuniecieY[i]) * szerokosc + (x + przesuniecieX[i])]
    kod = (kod << 1) | (sasiad >= srodek ? 1 : 0)
  }
  return kod
}

export function histogramSiatki(piksele, szerokosc, wysokosc, liczbaKomorek) {
  const komorki = Math.max(1, Math.floor(Number(liczbaKomorek)))
  const bokKomorki = Math.floor(szerokosc / komorki)
  const wysokoscKomorki = Math.floor(wysokosc / komorki)
  if (bokKomorki < 2 || wysokoscKomorki < 2) {
    throw new Error('Siatka jest za drobna dla tego obrazu.')
  }

  const prawa = bokKomorki * komorki
  const dol = wysokoscKomorki * komorki
  const histogram = new Float64Array(komorki * komorki * 256)
  const sumyKomorek = new Float64Array(komorki * komorki)

  for (let y = 1; y < wysokosc - 1; y++) {
    if (y >= dol) break
    const wiersz = Math.floor(y / wysokoscKomorki)
    for (let x = 1; x < szerokosc - 1; x++) {
      if (x >= prawa) break
      const kolumna = Math.floor(x / bokKomorki)
      const indeksKomorki = wiersz * komorki + kolumna
      histogram[indeksKomorki * 256 + kodLbp(piksele, szerokosc, x, y)] += 1
      sumyKomorek[indeksKomorki] += 1
    }
  }

  for (let komorka = 0; komorka < sumyKomorek.length; komorka++) {
    const suma = sumyKomorek[komorka]
    if (suma === 0) continue
    const start = komorka * 256
    for (let kubelek = 0; kubelek < 256; kubelek++) histogram[start + kubelek] /= suma
  }

  return histogram
}

export function odlegloscChiKwadrat(pierwszy, drugi) {
  if (pierwszy.length !== drugi.length) {
    throw new Error('Histogramy mają różną długość.')
  }
  let suma = 0
  for (let i = 0; i < pierwszy.length; i++) {
    const lacznie = pierwszy[i] + drugi[i]
    if (lacznie === 0) continue
    const roznica = pierwszy[i] - drugi[i]
    suma += (roznica * roznica) / lacznie
  }
  return suma
}

export function najblizszaProbka(histogram, probki) {
  let najlepsza = null
  for (let indeks = 0; indeks < probki.length; indeks++) {
    const odleglosc = odlegloscChiKwadrat(histogram, probki[indeks].histogram)
    if (!najlepsza || odleglosc < najlepsza.odleglosc) {
      najlepsza = { odleglosc, probka: probki[indeks] }
    }
  }
  return najlepsza
}

export function sprawdzPrzykladyLbp() {
  const jasne = new Uint8Array([
    9, 9, 9,
    9, 1, 9,
    9, 9, 9,
  ])
  const ciemne = new Uint8Array([
    0, 0, 0,
    0, 9, 0,
    0, 0, 0,
  ])
  const lewyGorny = new Uint8Array([
    9, 0, 0,
    0, 5, 0,
    0, 0, 0,
  ])
  if (kodLbp(jasne, 3, 1, 1) !== 255) throw new Error('LBP: jasne sąsiedztwo powinno dać 255.')
  if (kodLbp(ciemne, 3, 1, 1) !== 0) throw new Error('LBP: ciemne sąsiedztwo powinno dać 0.')
  if (kodLbp(lewyGorny, 3, 1, 1) !== 128) throw new Error('LBP: lewy górny sąsiad powinien dać 128.')

  const zgodne = new Float64Array([0.25, 0.75])
  if (odlegloscChiKwadrat(zgodne, zgodne) !== 0) throw new Error('Chi-kwadrat identycznych histogramów powinien być 0.')
  const rozneA = new Float64Array([1, 0])
  const rozneB = new Float64Array([0, 1])
  const odlegloscRoznych = odlegloscChiKwadrat(rozneA, rozneB)
  if (Math.abs(odlegloscRoznych - 2) > 1e-9) throw new Error('Chi-kwadrat rozłącznych histogramów powinien być 2.')

  const obrazA = new Uint8Array(100 * 100)
  const obrazB = new Uint8Array(100 * 100)
  for (let i = 0; i < obrazA.length; i++) {
    obrazA[i] = i % 251
    obrazB[i] = (i * 3) % 251
  }
  const histogramA = histogramSiatki(obrazA, 100, 100, 8)
  const histogramB = histogramSiatki(obrazB, 100, 100, 8)
  if (histogramA.length !== 64 * 256) throw new Error('Histogram siatki 8 x 8 powinien mieć 16384 kubełki.')
  if (odlegloscChiKwadrat(histogramA, histogramA) !== 0) throw new Error('Ta sama twarz powinna mieć odległość 0.')
  if (odlegloscChiKwadrat(histogramA, histogramB) <= 0) throw new Error('Różne obrazy powinny mieć dodatnią odległość.')
  for (let komorka = 0; komorka < 64; komorka++) {
    let suma = 0
    for (let kubelek = 0; kubelek < 256; kubelek++) suma += histogramA[komorka * 256 + kubelek]
    if (Math.abs(suma - 1) > 1e-9) throw new Error('Każda komórka siatki powinna sumować się do 1.')
  }
}
