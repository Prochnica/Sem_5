# Zadanie 3. Rozpoznawanie twarzy LBPH

Widok „Twarze” dopisuje do aplikacji rejestrację, identyfikację i weryfikację. Rozpoznawanie jest własne, w `frontend/src/lib/lbp.js`. Prostokąt twarzy bierze kaskada Haara z biblioteki tracking.js. Ta biblioteka nie liczy LBPH.

## Detekcja i normalizacja

Kaskada to Viola-Jones, klasyfikator `face` przeliczony z treningu OpenCV. Skala startowa 1, współczynnik 1,25, krok okna 1,5. Dłuższy bok zdjęcia jest ścinany do 720 pikseli, potem zostaje największy prostokąt. Na podglądzie widać czerwoną ramkę.

W pliku biblioteki całka kwadratów była w 32-bitowej liczbie całkowitej. Od około 170 pikseli na bok suma kwadratów się przelewa i detektor nic nie zwraca. Tablice całek w `frontend/public/detekcja/ViolaJones.js` są typu Float64.

Z wycinka powstaje skala szarości (0,299 R + 0,587 G + 0,114 B) i własne skalowanie dwuliniowe do 100 na 100.

Zbiór ORL jest już kadrem twarzy: 92 na 112, ciemne tło, twarz na wprost. Ocena tego zbioru nie uruchamia kaskady, tylko skaluje cały kadr. Kaskada na takim pliku szuka twarzy w twarzy i obcina brodę albo czoło.

Kontrola detektora: twarz s1/1 wklejona w środek szarego obrazu 320 na 320. Jedna detekcja, prostokąt 114 na 114 przy (100, 107), pięć okien się zgodziło. Twarz s10/1: 87 na 87 przy (111, 134).

## LBPH

Piksel wewnętrzny ma ośmiu sąsiadów, od lewego górnego zgodnie z ruchem wskazówek zegara. Bit jest 1, gdy sąsiad jest jaśniejszy albo równy środkowi. Pierwszy bit zostaje najstarszy: sam lewy górny sąsiad daje kod 128, wszyscy jaśniejsi dają 255, wszyscy ciemniejsi dają 0. Łata 3 na 3 to potwierdza. Dwa identyczne histogramy mają chi-kwadrat 0. Dwa rozłączne, każdy z masą w jednym kubełku, mają chi-kwadrat 2.

Siatka ma n na n komórek, n od 2 do 10, domyślnie 8. Komórka ma floor(100/n) pikseli. Pasek przy prawej i dolnej krawędzi, który nie mieści się w równych komórkach, odpada. W każdej komórce jest histogram 256 kubełków, liczony tylko tam, gdzie kod LBP istnieje. Komórka jest dzielona przez własną sumę. Próg nie zależy wtedy od tego, ile pikseli wpadło w środek, a ile w róg.

Odległość to chi-kwadrat: suma (a-b)^2 / (a+b) po kubełkach, w których a+b jest dodatnie. Klasa to etykieta próbki o najmniejszej odległości. W bazie są szare twarze 100 na 100, więc suwak siatki liczy histogramy od nowa.

## Ekran

Imię i przyciski: wczytaj zdjęcie, dodaj do bazy, dodaj kilka zdjęć, identyfikuj, weryfikuj. Osobno ocena ORL i ocena własnego folderu, w którym katalog jest osobą.

Identyfikacja patrzy na całą bazę. Weryfikacja tylko na próbki wybranej osoby. Zaakceptuj, gdy odległość jest mniejsza albo równa progowi. Inaczej odrzuć. Najbliższa twarz zostaje na ekranie także przy odrzuceniu.

Suwak progu ma zakres 0-80 i startuje od 51,7. To próg EER dla siatki 8 na 8. Inna siatka zmienia skalę odległości, więc ten próg do niej nie pasuje.

Zapis PNG składa wejście z ramką, twarz po normalizacji i najbliższą próbkę. JSON zapisuje decyzję oraz FAR, FRR i EER, jeśli ocena już była liczona.

## Ocena na ORL

Zbiór Olivetti Research Laboratory (AT&T): 40 osób, po 10 zdjęć, od kwietnia 1992 do kwietnia 1994. Przy korzystaniu ze zbioru należy podać źródło: F. Samaria i A. Harter, „Parameterisation of a stochastic model for human face identification”, 2nd IEEE Workshop on Applications of Computer Vision, grudzień 1994.

Podział po numerze pliku: 1-5 trening, 6-10 test. Identyfikacja jest w zbiorze zamkniętym i nie używa progu. Trafienia: 188 na 200, czyli 94,0%.

Weryfikacja bierze minimum chi-kwadrat. Para prawdziwa to zdjęcie testowe wobec pięciu próbek tej samej osoby. Para obca to to samo zdjęcie wobec próbek innej osoby. Jest 200 par prawdziwych i 7800 obcych.

Odległości prawdziwe: średnia 40,65, od 27,00 do 56,84. Obce: średnia 58,28, od 43,78 do 74,08. Między 43,78 a 56,84 rozkłady się nakładają, więc żaden próg nie zeruje obu błędów naraz.

EER jest przy progu 51,65. FAR i FRR wynoszą tam po 7,3%.

![FAR i FRR względem progu](wykres-far-frr.svg)

Czarna krzywa to FAR, czerwona to FRR, przerywana kreska to próg EER. Ten sam podział liczy przycisk „Oceń zbiór ORL”. Skrypt `frontend/scripts/ocena-orl.mjs` używa tych samych funkcji co przeglądarka.

Para kontrolna, już po skalowaniu całego kadru, bez Haara: s1/1 i s1/6 mają chi-kwadrat 56,3, a s1/1 i s10/1 mają 65,3. Najbliższy sąsiad jest właściwy, ale próg 51,7 tę parę odrzuca, bo w bazie jest tylko jedno zdjęcie wzorcowe, a EER było liczone przy pięciu.

## Wniosek

Przy pięciu zdjęciach treningowych na osobę LBPH trafia w 94,0% testów ORL. Przy progu EER 51,65 FAR i FRR wynoszą po 7,3%. Suwak startuje przy 51,7 i tam FAR jest 7,5%, a FRR 7,5%, bo część par tej samej osoby leży dalej niż część par obcych. Suwak w lewo obniża FAR i podnosi FRR. Jedno zdjęcie w bazie to za mało, żeby używać progu wyznaczonego na pięciu próbkach: sąsiad nadal wskaże właściwą osobę, a decyzja zaakceptuj/odrzuć już nie. Zbiór jest ustawiony na wprost i w podobnym świetle. Wynik mówi, jak metoda rozdziela te kadry, a nie jak zachowa się na zdjęciu z ulicy.
