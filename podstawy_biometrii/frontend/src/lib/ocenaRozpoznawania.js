import { odlegloscChiKwadrat } from './lbp.js'

export function podzielNaTreningITest(grupy, liczbaTreningowych) {
  const trening = []
  const test = []
  for (const grupa of grupy) {
    if (grupa.probki.length < 2) continue
    const ile = Math.min(Math.max(1, Math.floor(liczbaTreningowych)), grupa.probki.length - 1)
    for (let i = 0; i < grupa.probki.length; i++) {
      const wpis = { etykieta: grupa.etykieta, probka: grupa.probki[i] }
      if (i < ile) trening.push(wpis)
      else test.push(wpis)
    }
  }
  return { trening, test }
}

export function farIFrrPrzyProgu(genuiny, obce, prog) {
  let przyjeteObce = 0
  let odrzuconeWlasne = 0
  for (let i = 0; i < obce.length; i++) {
    if (obce[i] <= prog) przyjeteObce += 1
  }
  for (let i = 0; i < genuiny.length; i++) {
    if (genuiny[i] > prog) odrzuconeWlasne += 1
  }
  return {
    far: obce.length === 0 ? 0 : przyjeteObce / obce.length,
    frr: genuiny.length === 0 ? 0 : odrzuconeWlasne / genuiny.length,
  }
}

export function wyznaczEer(punkty) {
  let najlepszy = punkty[0]
  for (const punkt of punkty) {
    if (Math.abs(punkt.far - punkt.frr) < Math.abs(najlepszy.far - najlepszy.frr)) najlepszy = punkt
  }
  for (let i = 1; i < punkty.length; i++) {
    const poprzedni = punkty[i - 1]
    const biezacy = punkty[i]
    const roznicaPoprzednia = poprzedni.far - poprzedni.frr
    const roznicaBiezaca = biezacy.far - biezacy.frr
    if (roznicaPoprzednia === 0) {
      return { prog: poprzedni.prog, far: poprzedni.far, frr: poprzedni.frr }
    }
    if (roznicaPoprzednia * roznicaBiezaca < 0) {
      const udzial = roznicaPoprzednia / (roznicaPoprzednia - roznicaBiezaca)
      return {
        prog: poprzedni.prog + udzial * (biezacy.prog - poprzedni.prog),
        far: poprzedni.far + udzial * (biezacy.far - poprzedni.far),
        frr: poprzedni.frr + udzial * (biezacy.frr - poprzedni.frr),
      }
    }
  }
  return { prog: najlepszy.prog, far: najlepszy.far, frr: najlepszy.frr }
}

function zakresOdleglosci(wartosci) {
  let minimum = Infinity
  let maksimum = -Infinity
  let suma = 0
  for (const wartosc of wartosci) {
    if (wartosc < minimum) minimum = wartosc
    if (wartosc > maksimum) maksimum = wartosc
    suma += wartosc
  }
  return {
    minimum: wartosci.length ? minimum : 0,
    maksimum: wartosci.length ? maksimum : 0,
    srednia: wartosci.length ? suma / wartosci.length : 0,
  }
}

export function rozpocznijOcene(trening, test) {
  const poOsobach = new Map()
  for (const probka of trening) {
    let lista = poOsobach.get(probka.etykieta)
    if (!lista) {
      lista = []
      poOsobach.set(probka.etykieta, lista)
    }
    lista.push(probka.histogram)
  }
  return {
    poOsobach,
    etykiety: [...poOsobach.keys()],
    test,
    indeks: 0,
    trafienia: 0,
    genuiny: [],
    obce: [],
  }
}

export function krokOceny(stan, ile) {
  const koniec = Math.min(stan.test.length, stan.indeks + ile)
  for (; stan.indeks < koniec; stan.indeks++) {
    const proba = stan.test[stan.indeks]
    let najblizszaEtykieta = null
    let najmniejsza = Infinity
    for (let o = 0; o < stan.etykiety.length; o++) {
      const etykieta = stan.etykiety[o]
      const histogramy = stan.poOsobach.get(etykieta)
      let minimumOsoby = Infinity
      for (let h = 0; h < histogramy.length; h++) {
        const odleglosc = odlegloscChiKwadrat(proba.histogram, histogramy[h])
        if (odleglosc < minimumOsoby) minimumOsoby = odleglosc
      }
      if (etykieta === proba.etykieta) stan.genuiny.push(minimumOsoby)
      else stan.obce.push(minimumOsoby)
      if (minimumOsoby < najmniejsza) {
        najmniejsza = minimumOsoby
        najblizszaEtykieta = etykieta
      }
    }
    if (najblizszaEtykieta === proba.etykieta) stan.trafienia += 1
  }
  return stan.indeks >= stan.test.length
}

export function zakonczOcene(stan) {
  let maksimum = 0
  for (const wartosc of stan.genuiny) if (wartosc > maksimum) maksimum = wartosc
  for (const wartosc of stan.obce) if (wartosc > maksimum) maksimum = wartosc
  if (maksimum === 0) maksimum = 1

  const punkty = []
  const kroki = 200
  for (let i = 0; i <= kroki; i++) {
    const prog = (maksimum * i) / kroki
    const stawki = farIFrrPrzyProgu(stan.genuiny, stan.obce, prog)
    punkty.push({ prog, far: stawki.far, frr: stawki.frr })
  }

  return {
    dokladnosc: stan.test.length === 0 ? 0 : stan.trafienia / stan.test.length,
    trafienia: stan.trafienia,
    liczbaTestow: stan.test.length,
    liczbaGenuinow: stan.genuiny.length,
    liczbaObcych: stan.obce.length,
    genuiny: stan.genuiny,
    obce: stan.obce,
    punkty,
    eer: wyznaczEer(punkty),
    zakresGenuinow: zakresOdleglosci(stan.genuiny),
    zakresObcych: zakresOdleglosci(stan.obce),
  }
}

export function ocenHistogramy(trening, test) {
  const stan = rozpocznijOcene(trening, test)
  krokOceny(stan, test.length)
  return zakonczOcene(stan)
}

export function svgWykresuFarFrr(punkty, eer) {
  const szerokosc = 640
  const wysokosc = 360
  const lewo = 52
  const prawo = 16
  const gora = 16
  const dol = 36
  const maxProg = punkty[punkty.length - 1]?.prog || 1
  const x = (prog) => lewo + (prog / maxProg) * (szerokosc - lewo - prawo)
  const y = (udzial) => gora + (1 - udzial) * (wysokosc - gora - dol)
  const linia = (klucz) => punkty.map((punkt, indeks) => {
    const polecenie = indeks === 0 ? 'M' : 'L'
    return `${polecenie}${x(punkt.prog).toFixed(1)} ${y(punkt[klucz]).toFixed(1)}`
  }).join(' ')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${szerokosc}" height="${wysokosc}" viewBox="0 0 ${szerokosc} ${wysokosc}">
  <rect width="100%" height="100%" fill="#ffffff"/>
  <line x1="${lewo}" y1="${gora}" x2="${lewo}" y2="${wysokosc - dol}" stroke="#171717"/>
  <line x1="${lewo}" y1="${wysokosc - dol}" x2="${szerokosc - prawo}" y2="${wysokosc - dol}" stroke="#171717"/>
  <line x1="${x(eer.prog).toFixed(1)}" y1="${gora}" x2="${x(eer.prog).toFixed(1)}" y2="${wysokosc - dol}" stroke="#737373" stroke-dasharray="4 4"/>
  <path d="${linia('far')}" fill="none" stroke="#171717" stroke-width="2"/>
  <path d="${linia('frr')}" fill="none" stroke="#cc0000" stroke-width="2"/>
  <text x="8" y="20" font-size="12" font-family="sans-serif" fill="#171717">100%</text>
  <text x="16" y="${wysokosc - dol}" font-size="12" font-family="sans-serif" fill="#171717">0</text>
  <text x="${szerokosc - 88}" y="${wysokosc - 8}" font-size="12" font-family="sans-serif" fill="#171717">próg ${maxProg.toFixed(1)}</text>
  <text x="${lewo + 8}" y="28" font-size="12" font-family="sans-serif" fill="#171717">FAR</text>
  <text x="${lewo + 48}" y="28" font-size="12" font-family="sans-serif" fill="#cc0000">FRR</text>
</svg>
`
}
