<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { przygotujDetektor, wykryjTwarze } from '../lib/detekcjaHaar.js'
import { histogramSiatki, najblizszaProbka } from '../lib/lbp.js'
import { bokTwarzy, namalujSzaryObraz, znormalizujTwarz } from '../lib/normalizacjaTwarzy.js'
import {
  farIFrrPrzyProgu,
  krokOceny,
  podzielNaTreningITest,
  rozpocznijOcene,
  zakonczOcene,
} from '../lib/ocenaRozpoznawania.js'

const klasaPrzycisku = 'border border-neutral-400 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50'
const maksymalnyBokDetekcji = 720
const etykietaBoku = `${bokTwarzy} x ${bokTwarzy}`

const liczbaKomorek = ref(8)
const progDecyzyjny = ref(51.7)
const liczbaTreningowych = ref(5)
const imie = ref('')
const osobaWeryfikacji = ref('')
const nazwaPliku = ref('')
const komunikat = ref('')
const komunikatBledu = ref('')
const statusDetektora = ref('Wczytywanie kaskady Haar...')
const czyLiczyOcene = ref(false)
const postepOceny = ref('')
const opisWyniku = ref(null)
const liczbaWykrytych = ref(0)
const opisProstokata = ref('')
const czyJestZdjecie = ref(false)
const czyJestTwarz = ref(false)

const baza = shallowRef([])
const ocena = shallowRef(null)

const plotnoWejscia = ref(null)
const plotnoTwarzy = ref(null)
const plotnoNajblizszej = ref(null)
const plotnoWykresu = ref(null)
const wyborJednego = ref(null)
const wyborWielu = ref(null)
const wyborFolderu = ref(null)

let detektor = null
let plotnoZrodla = null
let pikseleTwarzy = null
let prostokatTwarzy = null
let numerWczytania = 0
let kolejnyId = 1
let probyWykresu = 0

const etykietaProgu = computed(() => Number(progDecyzyjny.value).toFixed(1))
const etykietaSiatki = computed(() => {
  const komorki = Number(liczbaKomorek.value)
  return `${komorki} x ${komorki}`
})

const osobyWBazie = computed(() => {
  const licznik = new Map()
  for (const wpis of baza.value) licznik.set(wpis.imie, (licznik.get(wpis.imie) ?? 0) + 1)
  return [...licznik.entries()].map(([nazwa, liczba]) => ({ nazwa, liczba }))
})

const opisOceny = computed(() => {
  const dane = ocena.value
  if (!dane) return ''
  const przyProgu = farIFrrPrzyProgu(dane.genuiny, dane.obce, Number(progDecyzyjny.value))
  const rozjazd = dane.siatka !== Number(liczbaKomorek.value) || dane.treningNaOsobe !== Number(liczbaTreningowych.value)
  const zdania = [
    `Identyfikacja: ${dane.trafienia}/${dane.liczbaTestow} (${procent(dane.dokladnosc)}).`,
    `EER przy progu ${dane.eer.prog.toFixed(2)}: FAR ${procent(dane.eer.far)}, FRR ${procent(dane.eer.frr)}.`,
    `Przy suwaku ${Number(progDecyzyjny.value).toFixed(1)}: FAR ${procent(przyProgu.far)}, FRR ${procent(przyProgu.frr)}.`,
    `Siatka ${dane.siatka} x ${dane.siatka}, trening ${dane.treningNaOsobe} zdjęć na osobę.`,
  ]
  if (rozjazd) zdania.push('Suwaki są inne niż przy tym liczeniu.')
  return zdania.join(' ')
})

function procent(udzial) {
  return `${(100 * udzial).toFixed(1)}%`
}

function odczekaj() {
  return new Promise((zakoncz) => {
    setTimeout(zakoncz, 0)
  })
}

function decyzjaDlaOdleglosci(odleglosc) {
  return odleglosc <= Number(progDecyzyjny.value) ? 'zaakceptuj' : 'odrzuć'
}

onMounted(async () => {
  window.addEventListener('resize', narysujWykresJesliJest)
  try {
    detektor = await przygotujDetektor()
    statusDetektora.value = 'Kaskada Haar gotowa.'
  }
  catch (blad) {
    statusDetektora.value = ''
    komunikatBledu.value = blad instanceof Error ? blad.message : 'Nie udało się uruchomić detektora.'
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', narysujWykresJesliJest)
})

watch(progDecyzyjny, () => {
  if (opisWyniku.value) {
    const decyzja = decyzjaDlaOdleglosci(opisWyniku.value.odleglosc)
    if (decyzja !== opisWyniku.value.decyzja) opisWyniku.value = { ...opisWyniku.value, decyzja }
  }
  narysujWykresJesliJest()
})

watch(liczbaKomorek, () => {
  if (!opisWyniku.value) return
  if (opisWyniku.value.tryb === 'weryfikacja') rozpoznaj(osobaWeryfikacji.value)
  else rozpoznaj(null)
})

function otworzJednoZdjecie() {
  wyborJednego.value?.click()
}

function otworzWieleZdjec() {
  wyborWielu.value?.click()
}

function otworzFolder() {
  wyborFolderu.value?.click()
}

async function poJednymZdjeciu(zdarzenie) {
  const plik = zdarzenie.target.files?.[0]
  zdarzenie.target.value = ''
  if (!plik) return
  await wczytajPlik(plik)
}

async function poWieluZdjeciach(zdarzenie) {
  const pliki = [...(zdarzenie.target.files ?? [])]
  zdarzenie.target.value = ''
  if (pliki.length === 0) return
  const nazwa = imie.value.trim()
  if (!nazwa) {
    komunikatBledu.value = 'Podaj imię przed dodaniem zdjęć.'
    return
  }
  const nowe = []
  const pominiete = []
  for (const plik of pliki) {
    const udaloSie = await wczytajPlik(plik)
    if (!udaloSie || !pikseleTwarzy) {
      pominiete.push(plik.name)
      continue
    }
    nowe.push({ id: kolejnyId++, imie: nazwa, piksele: pikseleTwarzy.slice() })
  }
  if (nowe.length > 0) {
    baza.value = [...baza.value, ...nowe]
    if (!osobaWeryfikacji.value) osobaWeryfikacji.value = nazwa
  }
  komunikat.value = `Dodano ${nowe.length} z ${pliki.length} dla ${nazwa}.`
  komunikatBledu.value = pominiete.length > 0 ? `Bez twarzy: ${pominiete.join(', ')}` : ''
}

async function bitmapaZPliku(plik) {
  try {
    return await createImageBitmap(plik, { imageOrientation: 'from-image' })
  }
  catch {
    return await createImageBitmap(plik)
  }
}

async function wczytajPlik(plik) {
  const token = ++numerWczytania
  nazwaPliku.value = plik.name
  komunikatBledu.value = ''
  let bitmapa
  try {
    bitmapa = await bitmapaZPliku(plik)
  }
  catch {
    komunikatBledu.value = 'Nie udało się odczytać pliku.'
    return false
  }
  if (token !== numerWczytania) {
    bitmapa.close()
    return false
  }

  const skala = Math.min(1, maksymalnyBokDetekcji / Math.max(bitmapa.width, bitmapa.height))
  const szerokosc = Math.max(1, Math.round(bitmapa.width * skala))
  const wysokosc = Math.max(1, Math.round(bitmapa.height * skala))
  plotnoZrodla = document.createElement('canvas')
  plotnoZrodla.width = szerokosc
  plotnoZrodla.height = wysokosc
  const kontekst = plotnoZrodla.getContext('2d', { willReadFrequently: true })
  kontekst.imageSmoothingEnabled = true
  kontekst.drawImage(bitmapa, 0, 0, szerokosc, wysokosc)
  bitmapa.close()

  if (!detektor) {
    try {
      detektor = await przygotujDetektor()
      statusDetektora.value = 'Kaskada Haar gotowa.'
    }
    catch (blad) {
      komunikatBledu.value = blad instanceof Error ? blad.message : 'Nie udało się uruchomić detektora.'
      return false
    }
  }
  if (token !== numerWczytania) return false

  let twarze = []
  try {
    const dane = kontekst.getImageData(0, 0, szerokosc, wysokosc)
    twarze = wykryjTwarze(detektor, dane.data, szerokosc, wysokosc)
  }
  catch (blad) {
    komunikatBledu.value = blad instanceof Error ? blad.message : 'Detekcja twarzy nie powiodła się.'
    return false
  }
  if (token !== numerWczytania) return false

  czyJestZdjecie.value = true
  liczbaWykrytych.value = twarze.length
  opisWyniku.value = null
  await nextTick()

  if (twarze.length === 0) {
    prostokatTwarzy = null
    pikseleTwarzy = null
    czyJestTwarz.value = false
    opisProstokata.value = ''
    namalujWejscie()
    komunikatBledu.value = 'Nie wykryto twarzy na tym zdjęciu.'
    komunikat.value = ''
    return false
  }

  prostokatTwarzy = twarze[0]
  opisProstokata.value = `${prostokatTwarzy.szerokosc} x ${prostokatTwarzy.wysokosc} przy (${prostokatTwarzy.x}, ${prostokatTwarzy.y})`
  const wycinek = kontekst.getImageData(
    prostokatTwarzy.x,
    prostokatTwarzy.y,
    prostokatTwarzy.szerokosc,
    prostokatTwarzy.wysokosc,
  )
  pikseleTwarzy = znormalizujTwarz(wycinek)
  czyJestTwarz.value = true
  namalujWejscie()
  await nextTick()
  if (plotnoTwarzy.value) namalujSzaryObraz(plotnoTwarzy.value, pikseleTwarzy, bokTwarzy, bokTwarzy)
  komunikat.value = twarze.length > 1
    ? `Wykryto ${twarze.length} twarzy. Używam największej.`
    : 'Wykryto jedną twarz.'
  return true
}

function namalujWejscie() {
  const plotno = plotnoWejscia.value
  if (!plotno || !plotnoZrodla) return
  plotno.width = plotnoZrodla.width
  plotno.height = plotnoZrodla.height
  const kontekst = plotno.getContext('2d')
  kontekst.drawImage(plotnoZrodla, 0, 0)
  if (!prostokatTwarzy) return
  kontekst.strokeStyle = '#cc0000'
  kontekst.lineWidth = Math.max(2, Math.round(Math.min(plotno.width, plotno.height) / 180))
  kontekst.strokeRect(prostokatTwarzy.x, prostokatTwarzy.y, prostokatTwarzy.szerokosc, prostokatTwarzy.wysokosc)
}

function dodajBiezace() {
  const nazwa = imie.value.trim()
  if (!nazwa) {
    komunikatBledu.value = 'Podaj imię.'
    return
  }
  if (!pikseleTwarzy) {
    komunikatBledu.value = 'Najpierw wczytaj zdjęcie, na którym jest twarz.'
    return
  }
  baza.value = [...baza.value, { id: kolejnyId++, imie: nazwa, piksele: pikseleTwarzy.slice() }]
  if (!osobaWeryfikacji.value) osobaWeryfikacji.value = nazwa
  komunikatBledu.value = ''
  komunikat.value = `Dodano zdjęcie osoby ${nazwa}. W bazie: ${baza.value.length}.`
}

function usunOsobe(nazwa) {
  baza.value = baza.value.filter((wpis) => wpis.imie !== nazwa)
  if (osobaWeryfikacji.value === nazwa) osobaWeryfikacji.value = osobyWBazie.value[0]?.nazwa ?? ''
}

function probkiDoPorownania(imieOsoby) {
  const wybrane = imieOsoby ? baza.value.filter((wpis) => wpis.imie === imieOsoby) : baza.value
  const siatka = Number(liczbaKomorek.value)
  return wybrane.map((wpis) => ({
    histogram: histogramSiatki(wpis.piksele, bokTwarzy, bokTwarzy, siatka),
    etykieta: wpis.imie,
    piksele: wpis.piksele,
  }))
}

function rozpoznaj(imieOsoby) {
  if (!pikseleTwarzy) {
    komunikatBledu.value = 'Najpierw wczytaj zdjęcie z wykrytą twarzą.'
    return
  }
  if (imieOsoby !== null && !imieOsoby) {
    komunikatBledu.value = 'Wybierz osobę do weryfikacji.'
    return
  }
  const probki = probkiDoPorownania(imieOsoby)
  if (probki.length === 0) {
    komunikatBledu.value = imieOsoby ? 'Ta osoba nie ma zdjęć w bazie.' : 'Baza jest pusta.'
    opisWyniku.value = null
    return
  }
  const histogram = histogramSiatki(pikseleTwarzy, bokTwarzy, bokTwarzy, Number(liczbaKomorek.value))
  const najlepsza = najblizszaProbka(histogram, probki)
  opisWyniku.value = {
    tryb: imieOsoby ? 'weryfikacja' : 'identyfikacja',
    imie: najlepsza.probka.etykieta,
    odleglosc: najlepsza.odleglosc,
    decyzja: decyzjaDlaOdleglosci(najlepsza.odleglosc),
  }
  komunikatBledu.value = ''
  const pikseleNajblizszej = najlepsza.probka.piksele
  nextTick(() => {
    if (plotnoNajblizszej.value) namalujSzaryObraz(plotnoNajblizszej.value, pikseleNajblizszej, bokTwarzy, bokTwarzy)
  })
}

function identyfikuj() {
  rozpoznaj(null)
}

function weryfikuj() {
  rozpoznaj(osobaWeryfikacji.value)
}

async function twarzZBitmapy(bitmapa) {
  const plotno = document.createElement('canvas')
  plotno.width = bitmapa.width
  plotno.height = bitmapa.height
  const kontekst = plotno.getContext('2d', { willReadFrequently: true })
  kontekst.drawImage(bitmapa, 0, 0)
  return znormalizujTwarz(kontekst.getImageData(0, 0, plotno.width, plotno.height))
}

async function pikseleZAdresu(adres) {
  const odpowiedz = await fetch(adres)
  if (!odpowiedz.ok) throw new Error(`Brak pliku ${adres}`)
  const bitmapa = await createImageBitmap(await odpowiedz.blob())
  const piksele = await twarzZBitmapy(bitmapa)
  bitmapa.close()
  return piksele
}

async function ocenWbudowanyOrl() {
  if (czyLiczyOcene.value) return
  czyLiczyOcene.value = true
  komunikatBledu.value = ''
  const grupy = []
  try {
    let wczytane = 0
    for (let numerOsoby = 1; numerOsoby <= 40; numerOsoby++) {
      const probki = []
      for (let numerZdjecia = 1; numerZdjecia <= 10; numerZdjecia++) {
        wczytane += 1
        postepOceny.value = `Wczytywanie ${wczytane}/400`
        probki.push(await pikseleZAdresu(`/orl/s${numerOsoby}/${numerZdjecia}.png`))
      }
      grupy.push({ etykieta: `s${numerOsoby}`, probki })
    }
    await policzOcene(grupy)
  }
  catch (blad) {
    komunikatBledu.value = blad instanceof Error ? blad.message : 'Ocena nie powiodła się.'
    postepOceny.value = ''
  }
  finally {
    czyLiczyOcene.value = false
  }
}

async function poWyborzeFolderu(zdarzenie) {
  const pliki = [...(zdarzenie.target.files ?? [])].filter((plik) => /\.(png|jpe?g|webp|bmp|gif)$/i.test(plik.name))
  zdarzenie.target.value = ''
  if (pliki.length === 0) {
    komunikatBledu.value = 'W folderze nie ma obrazów PNG albo JPEG.'
    return
  }
  if (czyLiczyOcene.value) return
  czyLiczyOcene.value = true
  komunikatBledu.value = ''
  try {
    const mapa = new Map()
    for (const plik of pliki) {
      const sciezka = plik.webkitRelativePath || plik.name
      const czesci = sciezka.split('/')
      const etykieta = czesci.length >= 2 ? czesci[czesci.length - 2] : 'osoba'
      const lista = mapa.get(etykieta) ?? []
      lista.push(plik)
      mapa.set(etykieta, lista)
    }
    const grupy = []
    let wczytane = 0
    const pary = [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))
    for (const [etykieta, lista] of pary) {
      lista.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
      const probki = []
      for (const plik of lista) {
        wczytane += 1
        postepOceny.value = `Wczytywanie ${wczytane}/${pliki.length}`
        const bitmapa = await bitmapaZPliku(plik)
        probki.push(await twarzZBitmapy(bitmapa))
        bitmapa.close()
      }
      grupy.push({ etykieta, probki })
    }
    await policzOcene(grupy)
  }
  catch (blad) {
    komunikatBledu.value = blad instanceof Error ? blad.message : 'Ocena nie powiodła się.'
    postepOceny.value = ''
  }
  finally {
    czyLiczyOcene.value = false
  }
}

async function histogramyZListy(lista) {
  const siatka = Number(liczbaKomorek.value)
  const wynik = []
  for (let i = 0; i < lista.length; i++) {
    wynik.push({
      etykieta: lista[i].etykieta,
      histogram: histogramSiatki(lista[i].probka, bokTwarzy, bokTwarzy, siatka),
    })
    if (i % 20 === 19) {
      postepOceny.value = `Histogramy ${i + 1}/${lista.length}`
      await odczekaj()
    }
  }
  return wynik
}

async function policzOcene(grupy) {
  const { trening, test } = podzielNaTreningITest(grupy, Number(liczbaTreningowych.value))
  if (test.length === 0) {
    komunikatBledu.value = 'Za mało zdjęć. Każda osoba potrzebuje co najmniej dwóch.'
    postepOceny.value = ''
    return
  }
  postepOceny.value = 'Liczenie histogramów...'
  await odczekaj()
  const treningH = await histogramyZListy(trening)
  const testH = await histogramyZListy(test)
  const stan = rozpocznijOcene(treningH, testH)
  while (!krokOceny(stan, 2)) {
    postepOceny.value = `Porównania ${stan.indeks}/${testH.length}`
    await odczekaj()
  }
  ocena.value = {
    ...zakonczOcene(stan),
    siatka: Number(liczbaKomorek.value),
    treningNaOsobe: Number(liczbaTreningowych.value),
  }
  postepOceny.value = ''
  komunikat.value = `Ocena: ${ocena.value.trafienia}/${ocena.value.liczbaTestow} identyfikacji.`
  await nextTick()
  narysujWykresJesliJest()
}

function narysujWykresJesliJest() {
  const plotno = plotnoWykresu.value
  const dane = ocena.value
  if (!plotno || !dane) return
  const szerokosc = plotno.clientWidth
  const wysokosc = plotno.clientHeight || 220
  if (szerokosc === 0) {
    if (probyWykresu < 10) {
      probyWykresu += 1
      requestAnimationFrame(narysujWykresJesliJest)
    }
    return
  }
  probyWykresu = 0

  const gestosc = window.devicePixelRatio || 1
  plotno.width = Math.round(szerokosc * gestosc)
  plotno.height = Math.round(wysokosc * gestosc)
  const kontekst = plotno.getContext('2d')
  kontekst.setTransform(gestosc, 0, 0, gestosc, 0, 0)
  kontekst.fillStyle = '#ffffff'
  kontekst.fillRect(0, 0, szerokosc, wysokosc)

  const lewo = 44
  const prawo = 12
  const gora = 12
  const dol = 28
  const maxProg = dane.punkty[dane.punkty.length - 1]?.prog || 1
  const xProg = (prog) => lewo + (Math.max(0, Math.min(maxProg, prog)) / maxProg) * (szerokosc - lewo - prawo)
  const yUdzial = (udzial) => gora + (1 - udzial) * (wysokosc - gora - dol)

  kontekst.strokeStyle = '#171717'
  kontekst.lineWidth = 1
  kontekst.beginPath()
  kontekst.moveTo(lewo, gora)
  kontekst.lineTo(lewo, wysokosc - dol)
  kontekst.lineTo(szerokosc - prawo, wysokosc - dol)
  kontekst.stroke()

  function linia(klucz, kolor) {
    kontekst.beginPath()
    dane.punkty.forEach((punkt, indeks) => {
      const x = xProg(punkt.prog)
      const y = yUdzial(punkt[klucz])
      if (indeks === 0) kontekst.moveTo(x, y)
      else kontekst.lineTo(x, y)
    })
    kontekst.strokeStyle = kolor
    kontekst.lineWidth = 2
    kontekst.stroke()
  }

  kontekst.save()
  kontekst.setLineDash([4, 4])
  kontekst.strokeStyle = '#737373'
  kontekst.lineWidth = 1
  kontekst.beginPath()
  kontekst.moveTo(xProg(dane.eer.prog), gora)
  kontekst.lineTo(xProg(dane.eer.prog), wysokosc - dol)
  kontekst.stroke()
  kontekst.restore()

  linia('far', '#171717')
  linia('frr', '#cc0000')

  kontekst.strokeStyle = '#1d4ed8'
  kontekst.lineWidth = 1
  kontekst.beginPath()
  kontekst.moveTo(xProg(Number(progDecyzyjny.value)), gora)
  kontekst.lineTo(xProg(Number(progDecyzyjny.value)), wysokosc - dol)
  kontekst.stroke()

  kontekst.fillStyle = '#171717'
  kontekst.font = '12px sans-serif'
  kontekst.fillText('100%', 2, gora + 10)
  kontekst.fillText('0', 2, wysokosc - dol)
  kontekst.fillText(maxProg.toFixed(1), szerokosc - 36, wysokosc - 8)
}

function pobierzBlob(blob, nazwa) {
  const adres = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = adres
  link.download = nazwa
  link.click()
  URL.revokeObjectURL(adres)
}

function zapiszPng() {
  if (!plotnoZrodla) return
  const panel = 240
  const plotno = document.createElement('canvas')
  plotno.width = panel * 3 + 32
  plotno.height = panel + 72
  const kontekst = plotno.getContext('2d')
  kontekst.fillStyle = '#ffffff'
  kontekst.fillRect(0, 0, plotno.width, plotno.height)
  kontekst.fillStyle = '#171717'
  kontekst.font = '14px sans-serif'
  const podpisy = ['Wejście', `Twarz ${etykietaBoku}`, 'Najbliższa z bazy']
  const zrodla = [plotnoWejscia.value, plotnoTwarzy.value, opisWyniku.value ? plotnoNajblizszej.value : null]
  zrodla.forEach((zrodlo, indeks) => {
    const x = 16 + indeks * panel
    kontekst.fillText(podpisy[indeks], x, 20)
    if (!zrodlo || zrodlo.width === 0) return
    const skala = Math.min((panel - 24) / zrodlo.width, (panel - 36) / zrodlo.height)
    kontekst.drawImage(zrodlo, x, 28, zrodlo.width * skala, zrodlo.height * skala)
  })
  const linia = opisWyniku.value
    ? `${opisWyniku.value.tryb}: ${opisWyniku.value.imie}, odległość ${opisWyniku.value.odleglosc.toFixed(2)}, ${opisWyniku.value.decyzja}`
    : 'Brak decyzji'
  kontekst.fillText(`${linia}. Próg ${etykietaProgu.value}, siatka ${etykietaSiatki.value}.`, 16, panel + 48)
  plotno.toBlob((blob) => {
    if (blob) pobierzBlob(blob, 'wynik-twarzy.png')
  }, 'image/png')
}

function zapiszJson() {
  const przyProgu = ocena.value
    ? farIFrrPrzyProgu(ocena.value.genuiny, ocena.value.obce, Number(progDecyzyjny.value))
    : null
  const dane = {
    plik: nazwaPliku.value,
    siatka: Number(liczbaKomorek.value),
    prog: Number(progDecyzyjny.value),
    wynik: opisWyniku.value
      ? {
          tryb: opisWyniku.value.tryb,
          imie: opisWyniku.value.imie,
          odleglosc: opisWyniku.value.odleglosc,
          decyzja: opisWyniku.value.decyzja,
        }
      : null,
    ocena: ocena.value
      ? {
          dokladnosc: ocena.value.dokladnosc,
          trafienia: ocena.value.trafienia,
          liczbaTestow: ocena.value.liczbaTestow,
          eer: ocena.value.eer,
          siatka: ocena.value.siatka,
          treningNaOsobe: ocena.value.treningNaOsobe,
          przyProgu,
        }
      : null,
  }
  pobierzBlob(new Blob([JSON.stringify(dane, null, 2)], { type: 'application/json' }), 'wynik-twarzy.json')
}
</script>

<template>
  <div class="mt-4 flex flex-col gap-4">
    <p class="text-sm text-neutral-600">
      {{ statusDetektora || 'Detektor twarzy niedostępny.' }}
      Pojedyncze zdjęcie idzie przez kaskadę Haara. Zbiór ORL i folder są już kadrami twarzy.
    </p>
    <p v-if="komunikatBledu" class="text-sm text-red-700">
      {{ komunikatBledu }}
    </p>
    <p v-if="komunikat" class="text-sm text-neutral-600">
      {{ komunikat }}
    </p>

    <div class="flex flex-wrap items-center gap-2">
      <label class="flex items-center gap-2 text-sm">
        Imię
        <input v-model="imie" class="border border-neutral-400 bg-white px-2 py-1" type="text">
      </label>
      <button type="button" :class="klasaPrzycisku" @click="otworzJednoZdjecie">
        Wczytaj zdjęcie
      </button>
      <button type="button" :class="klasaPrzycisku" :disabled="!czyJestTwarz" @click="dodajBiezace">
        Dodaj do bazy
      </button>
      <button type="button" :class="klasaPrzycisku" @click="otworzWieleZdjec">
        Dodaj kilka zdjęć
      </button>
      <button type="button" :class="klasaPrzycisku" :disabled="!czyJestTwarz || baza.length === 0" @click="identyfikuj">
        Identyfikuj
      </button>
      <button type="button" :class="klasaPrzycisku" :disabled="!czyJestTwarz || !osobaWeryfikacji" @click="weryfikuj">
        Weryfikuj
      </button>
      <button type="button" :class="klasaPrzycisku" :disabled="!czyJestZdjecie" @click="zapiszPng">
        Zapisz PNG
      </button>
      <button type="button" :class="klasaPrzycisku" :disabled="!opisWyniku && !ocena" @click="zapiszJson">
        Zapisz JSON
      </button>
      <span v-if="nazwaPliku" class="text-sm text-neutral-600">{{ nazwaPliku }}</span>
    </div>

    <input ref="wyborJednego" class="hidden" type="file" accept="image/*" @change="poJednymZdjeciu">
    <input ref="wyborWielu" class="hidden" type="file" accept="image/*" multiple @change="poWieluZdjeciach">

    <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
      <span class="w-52">Siatka LBP: {{ etykietaSiatki }}</span>
      <input v-model.number="liczbaKomorek" class="w-full" type="range" min="2" max="10" step="1">
    </label>
    <label class="flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
      <span class="w-52">Próg: {{ etykietaProgu }}</span>
      <input v-model.number="progDecyzyjny" class="w-full" type="range" min="0" max="80" step="0.1">
    </label>
    <p class="text-sm text-neutral-600">
      Domyślny próg 51,7 jest przy EER dla siatki 8 x 8 na zbiorze ORL. Inna siatka zmienia skalę odległości.
    </p>

    <div class="flex flex-wrap items-center gap-3 text-sm">
      <label class="flex items-center gap-2">
        Osoba do weryfikacji
        <select v-model="osobaWeryfikacji" class="border border-neutral-400 bg-white px-2 py-1" :disabled="osobyWBazie.length === 0">
          <option v-for="osoba in osobyWBazie" :key="osoba.nazwa" :value="osoba.nazwa">
            {{ osoba.nazwa }} ({{ osoba.liczba }})
          </option>
        </select>
      </label>
      <span class="text-neutral-600">Baza: {{ baza.length }} zdjęć, {{ osobyWBazie.length }} osób.</span>
    </div>

    <ul v-if="osobyWBazie.length" class="flex flex-col gap-1 text-sm">
      <li v-for="osoba in osobyWBazie" :key="osoba.nazwa" class="flex items-center gap-2">
        <span>{{ osoba.nazwa }} ({{ osoba.liczba }})</span>
        <button type="button" :class="klasaPrzycisku" @click="usunOsobe(osoba.nazwa)">
          Usuń
        </button>
      </li>
    </ul>

    <div class="grid gap-4 md:grid-cols-3">
      <figure>
        <figcaption class="mb-1 text-sm">
          Wejście<span v-if="opisProstokata">, twarz {{ opisProstokata }}</span>
          <span v-if="liczbaWykrytych > 1">, wykryto {{ liczbaWykrytych }}</span>
        </figcaption>
        <div class="border border-neutral-300 bg-white">
          <canvas v-show="czyJestZdjecie" ref="plotnoWejscia" class="mx-auto block max-h-80 max-w-full" />
          <div v-if="!czyJestZdjecie" class="flex min-h-48 items-center justify-center px-4 text-center text-sm text-neutral-500">
            Tu pojawi się zdjęcie z ramką twarzy
          </div>
        </div>
      </figure>
      <figure>
        <figcaption class="mb-1 text-sm">
          Twarz po normalizacji, {{ etykietaBoku }}
        </figcaption>
        <div class="flex min-h-48 items-center justify-center border border-neutral-300 bg-white">
          <canvas v-show="czyJestTwarz" ref="plotnoTwarzy" class="h-44 w-44" />
          <div v-if="!czyJestTwarz" class="px-4 text-center text-sm text-neutral-500">
            Szara twarz o stałym rozmiarze
          </div>
        </div>
      </figure>
      <figure>
        <figcaption class="mb-1 text-sm">
          Najbliższa twarz z bazy
        </figcaption>
        <div class="flex min-h-48 items-center justify-center border border-neutral-300 bg-white">
          <canvas v-show="opisWyniku" ref="plotnoNajblizszej" class="h-44 w-44" />
          <div v-if="!opisWyniku" class="px-4 text-center text-sm text-neutral-500">
            Po identyfikacji albo weryfikacji
          </div>
        </div>
      </figure>
    </div>

    <p v-if="opisWyniku" class="text-sm">
      <template v-if="opisWyniku.tryb === 'weryfikacja'">
        Weryfikacja osoby {{ opisWyniku.imie }}: odległość {{ opisWyniku.odleglosc.toFixed(2) }}, {{ opisWyniku.decyzja }}.
      </template>
      <template v-else>
        Identyfikacja, najbliższa {{ opisWyniku.imie }}: odległość {{ opisWyniku.odleglosc.toFixed(2) }}, {{ opisWyniku.decyzja }}.
      </template>
    </p>

    <div class="border-t border-neutral-200 pt-4">
      <h2 class="text-sm">
        Ocena na zbiorze
      </h2>
      <div class="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" :class="klasaPrzycisku" :disabled="czyLiczyOcene" @click="ocenWbudowanyOrl">
          Oceń zbiór ORL
        </button>
        <button type="button" :class="klasaPrzycisku" :disabled="czyLiczyOcene" @click="otworzFolder">
          Oceń folder
        </button>
        <span v-if="postepOceny" class="text-sm text-neutral-600">{{ postepOceny }}</span>
      </div>
      <label class="mt-3 flex flex-col gap-2 text-sm sm:flex-row sm:items-center">
        <span class="w-64">Zdjęć treningowych na osobę: {{ liczbaTreningowych }}</span>
        <input v-model.number="liczbaTreningowych" class="w-full" type="range" min="1" max="9" step="1">
      </label>
      <input ref="wyborFolderu" class="hidden" type="file" multiple webkitdirectory @change="poWyborzeFolderu">
      <p v-if="opisOceny" class="mt-3 text-sm">
        {{ opisOceny }}
      </p>
      <div v-if="ocena" class="mt-3 border border-neutral-300 bg-white">
        <canvas ref="plotnoWykresu" class="block h-56 w-full" />
      </div>
      <p v-if="ocena" class="mt-2 text-sm text-neutral-600">
        Czarna linia to FAR, czerwona to FRR. Szara kreska to EER, niebieska to bieżący próg.
      </p>
    </div>
  </div>
</template>
