import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { wykryjTwarze } from '../src/lib/detekcjaHaar.js'
import { histogramSiatki, sprawdzPrzykladyLbp } from '../src/lib/lbp.js'
import { bokTwarzy, skalujDwuliniowo } from '../src/lib/normalizacjaTwarzy.js'
import { ocenHistogramy, podzielNaTreningITest, svgWykresuFarFrr } from '../src/lib/ocenaRozpoznawania.js'
import { czytajPgm } from './pgm.js'
import { pngSzary } from './png.js'

const katalogSkryptu = path.dirname(fileURLToPath(import.meta.url))
const katalogProjektu = path.resolve(katalogSkryptu, '../..')
const katalogOrl = path.join(katalogProjektu, 'dane', 'orl')
const katalogPng = path.join(katalogProjektu, 'frontend', 'public', 'orl')
const katalogPrzykladow = path.join(katalogProjektu, 'frontend', 'public', 'przyklady')
const katalogSprawozdania = path.join(katalogProjektu, 'sprawozdanie')
const siatka = 8
const treningNaOsobe = 5
const bokTla = 320
const jasnoscTla = 186

function porownajNazwy(a, b) {
  return a.localeCompare(b, 'en', { numeric: true })
}

function wczytajTracking() {
  const sandbox = { console, navigator: {} }
  sandbox.window = sandbox
  vm.createContext(sandbox)
  const katalog = path.join(katalogProjektu, 'frontend', 'public', 'detekcja')
  for (const nazwa of ['tracking.js', 'DisjointSet.js', 'Math.js', 'Image.js', 'ViolaJones.js', 'face-min.js']) {
    vm.runInContext(readFileSync(path.join(katalog, nazwa), 'utf8'), sandbox, { filename: nazwa })
  }
  return sandbox.tracking
}

function obrazZTlem(piksele, szerokosc, wysokosc) {
  const obraz = new Uint8Array(bokTla * bokTla)
  obraz.fill(jasnoscTla)
  const x0 = Math.floor((bokTla - szerokosc) / 2)
  const y0 = Math.floor((bokTla - wysokosc) / 2)
  for (let y = 0; y < wysokosc; y++) {
    for (let x = 0; x < szerokosc; x++) obraz[(y0 + y) * bokTla + x0 + x] = piksele[y * szerokosc + x]
  }
  return { obraz, x0, y0, szerokoscTwarzy: szerokosc, wysokoscTwarzy: wysokosc }
}

function rgbaZSzarego(piksele) {
  const rgba = new Uint8ClampedArray(piksele.length * 4)
  for (let i = 0; i < piksele.length; i++) {
    const wartosc = piksele[i]
    const offset = i * 4
    rgba[offset] = wartosc
    rgba[offset + 1] = wartosc
    rgba[offset + 2] = wartosc
    rgba[offset + 3] = 255
  }
  return rgba
}

function prostokatyNachodza(a, b) {
  const prawa = Math.min(a.x + a.szerokosc, b.x + b.szerokosc)
  const dol = Math.min(a.y + a.wysokosc, b.y + b.wysokosc)
  const lewa = Math.max(a.x, b.x)
  const gora = Math.max(a.y, b.y)
  return prawa > lewa && dol > gora
}

async function wczytajOsobe(nazwa) {
  const pliki = (await readdir(path.join(katalogOrl, nazwa)))
    .filter((plik) => plik.endsWith('.pgm'))
    .sort(porownajNazwy)
  const probki = []
  for (const plik of pliki) {
    const pgm = czytajPgm(await readFile(path.join(katalogOrl, nazwa, plik)))
    const znormalizowane = skalujDwuliniowo(pgm.piksele, pgm.szerokosc, pgm.wysokosc, bokTwarzy, bokTwarzy)
    probki.push({
      nazwaPliku: plik,
      oryginal: pgm,
      piksele: znormalizowane,
    })
  }
  return { etykieta: nazwa, probki }
}

async function zapiszPngOsoby(grupa) {
  const katalog = path.join(katalogPng, grupa.etykieta)
  await mkdir(katalog, { recursive: true })
  for (const probka of grupa.probki) {
    const numer = probka.nazwaPliku.replace(/\.pgm$/, '.png')
    const png = pngSzary(probka.oryginal.piksele, probka.oryginal.szerokosc, probka.oryginal.wysokosc)
    await writeFile(path.join(katalog, numer), png)
  }
}

function sprawdzDetekcje(tracking, grupa, nazwaPliku) {
  const probka = grupa.probki.find((wpis) => wpis.nazwaPliku === nazwaPliku)
  const tlo = obrazZTlem(probka.oryginal.piksele, probka.oryginal.szerokosc, probka.oryginal.wysokosc)
  const twarze = wykryjTwarze(tracking, rgbaZSzarego(tlo.obraz), bokTla, bokTla)
  const oczekiwany = {
    x: tlo.x0,
    y: tlo.y0,
    szerokosc: tlo.szerokoscTwarzy,
    wysokosc: tlo.wysokoscTwarzy,
  }
  const trafiona = twarze.some((twarz) => prostokatyNachodza(twarz, oczekiwany))
  return {
    plik: `${grupa.etykieta}/${nazwaPliku}`,
    liczbaTwarzy: twarze.length,
    pierwsza: twarze[0] ?? null,
    nachodziNaTwarz: trafiona,
  }
}

async function main() {
  sprawdzPrzykladyLbp()
  console.log('LBP ok')

  const nazwy = (await readdir(katalogOrl, { withFileTypes: true }))
    .filter((wpis) => wpis.isDirectory() && /^s\d+$/.test(wpis.name))
    .map((wpis) => wpis.name)
    .sort(porownajNazwy)

  const grupy = []
  for (const nazwa of nazwy) grupy.push(await wczytajOsobe(nazwa))
  console.log(`osoby ${grupy.length}, zdjęcia ${grupy.reduce((suma, grupa) => suma + grupa.probki.length, 0)}`)

  await mkdir(katalogPng, { recursive: true })
  await mkdir(katalogPrzykladow, { recursive: true })
  for (const grupa of grupy) await zapiszPngOsoby(grupa)

  const przyklady = [
    ['osoba-a.png', grupy.find((grupa) => grupa.etykieta === 's1'), '1.pgm'],
    ['osoba-a-inne.png', grupy.find((grupa) => grupa.etykieta === 's1'), '6.pgm'],
    ['osoba-b.png', grupy.find((grupa) => grupa.etykieta === 's10'), '1.pgm'],
  ]
  for (const [nazwa, grupa, plik] of przyklady) {
    const probka = grupa.probki.find((wpis) => wpis.nazwaPliku === plik)
    const tlo = obrazZTlem(probka.oryginal.piksele, probka.oryginal.szerokosc, probka.oryginal.wysokosc)
    await writeFile(path.join(katalogPrzykladow, nazwa), pngSzary(tlo.obraz, bokTla, bokTla))
  }

  const tracking = wczytajTracking()
  const detekcja = [
    sprawdzDetekcje(tracking, grupy.find((grupa) => grupa.etykieta === 's1'), '1.pgm'),
    sprawdzDetekcje(tracking, grupy.find((grupa) => grupa.etykieta === 's10'), '1.pgm'),
  ]
  console.log('detekcja', JSON.stringify(detekcja))

  const podzial = podzielNaTreningITest(
    grupy.map((grupa) => ({
      etykieta: grupa.etykieta,
      probki: grupa.probki.map((probka) => probka.piksele),
    })),
    treningNaOsobe,
  )
  const trening = podzial.trening.map((wpis) => ({
    etykieta: wpis.etykieta,
    histogram: histogramSiatki(wpis.probka, bokTwarzy, bokTwarzy, siatka),
  }))
  const test = podzial.test.map((wpis) => ({
    etykieta: wpis.etykieta,
    histogram: histogramSiatki(wpis.probka, bokTwarzy, bokTwarzy, siatka),
  }))

  const start = performance.now()
  const ocena = ocenHistogramy(trening, test)
  const czasMs = Math.round(performance.now() - start)
  const zapis = {
    zbior: 'ORL / AT&T',
    siatka,
    treningNaOsobe,
    bokTwarzy,
    czasMs,
    dokladnosc: ocena.dokladnosc,
    trafienia: ocena.trafienia,
    liczbaTestow: ocena.liczbaTestow,
    liczbaGenuinow: ocena.liczbaGenuinow,
    liczbaObcych: ocena.liczbaObcych,
    eer: ocena.eer,
    zakresGenuinow: ocena.zakresGenuinow,
    zakresObcych: ocena.zakresObcych,
    detekcja,
    kontrolaLbp: 'ok',
  }
  await mkdir(katalogSprawozdania, { recursive: true })
  await writeFile(path.join(katalogSprawozdania, 'wyniki-twarze.json'), `${JSON.stringify(zapis, null, 2)}\n`)
  await writeFile(path.join(katalogSprawozdania, 'wykres-far-frr.svg'), svgWykresuFarFrr(ocena.punkty, ocena.eer))
  console.log(JSON.stringify(zapis, null, 2))
}

main().catch((blad) => {
  console.error(blad)
  process.exit(1)
})
