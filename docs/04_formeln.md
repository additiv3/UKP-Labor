# 04 — Formeln und Test-Referenzwerte

Annahmen: Gauß-Strahl (TEM00, ggf. mit M²), Gauß-förmiges Zeitprofil, τ = FWHM. Alle Größen in SI.
`formelVersion = "1.3"` (bei Änderung hochzählen, wird im Versuchs-Snapshot gespeichert).
1.0 → 1.1 (v0.9): Burst-Modus. Ohne Burst (n < 2) sind alle Werte identisch zu 1.0.
1.1 → 1.2 (v0.12): Pulspicker-Teiler. Ohne Teiler (N_PP < 2) sind alle Werte identisch zu 1.1.
1.2 → 1.3 (v0.13): Wärmekenngrößen, Leistungskurve, Objektzeiten im Parameterplan. Die Snapshot-Werte sind identisch zu 1.2
(die neuen Größen hängen vom Werkstoff ab bzw. gehören zum Plan und werden nicht im Snapshot gespeichert).

## Puls und Leistung
| Größe | Formel |
|---|---|
| Pulsenergie | $E_p = P_{avg} / f_{rep}$ |
| Spitzenleistung (Gauß) | $P_{pk} = 2\sqrt{\ln 2/\pi}\; E_p/\tau \approx 0{,}9394\,E_p/\tau$ |
| Spitzenleistung (sech², optional) | $P_{pk} \approx 0{,}8814\,E_p/\tau$ |
| Abschwächung für Zielenergie | $T = E_{ziel}/E_{max}$ |

## Strahl und Kaustik
| Größe | Formel |
|---|---|
| Fokusradius (1/e²) | $w_0 = M^2 \lambda f / (\pi w_L)$, $w_L$ = Strahlradius an der Linse |
| Rayleighlänge | $z_R = \pi w_0^2 / (M^2 \lambda)$ |
| Kaustik | $w(z) = w_0\sqrt{1+(z/z_R)^2}$ |
| Schärfentiefe | $2 z_R$ |

## Fluenz und Intensität
| Größe | Formel |
|---|---|
| Spitzenfluenz | $F_0 = 2E_p/(\pi w_0^2)$ |
| Mittlere Fluenz | $\bar F = E_p/(\pi w_0^2) = F_0/2$ |
| Fluenz bei Defokus | $F_0(z) = 2E_p/(\pi w(z)^2)$ |
| Spitzenintensität | $I_0 = 2P_{pk}/(\pi w_0^2)$ |

UI-Anzeige von Fluenz in J/cm², Intensität in W/cm² (1 J/cm² = 10⁴ J/m²).

## Scannen
| Größe | Formel |
|---|---|
| Pulsabstand | $\Delta x = v/f_{rep}$ |
| Pulsüberlapp | $OL = 1 - \Delta x/(2w_0)$ (negativ = Lücke) |
| Pulse pro Spotdurchmesser (1D) | $N_{1D} = 2w_0/\Delta x$ |
| Pulse pro Fläche πw0² (2D) | $N_{2D} = \pi w_0^2/(\Delta x\, h)$ |
| Linienüberlapp | $OL_h = 1 - h/(2w_0)$ |
| Bearbeitungszeit Fläche | $t = N_{layer}\, A/(v\,h)$ (ohne Sprung-/Beschleunigungszeiten) |

## Ablation
| Größe | Formel |
|---|---|
| Kraterradius | $r_{abl} = w_0\sqrt{\tfrac12\ln(F_0/F_{th})}$, $D = 2r_{abl}$ (nur für $F_0 > F_{th}$) |
| Tiefe pro Puls (Zentrum) | $z_{abl} = \delta\ln(F_0/F_{th})$ |
| Volumen pro Puls | $V_p = \tfrac{\pi w_0^2\delta}{4}\ln^2(F_0/F_{th})$ |
| Spezifische Abtragsrate | $\dot V/P = \tfrac{\delta}{2F_0}\ln^2(F_0/F_{th})$ |
| Optimum (Gauß) | $F_{0,opt} = e^2 F_{th}$, $(\dot V/P)_{max} = 2\delta/(e^2 F_{th})$ |
| Inkubation | $F_{th}(N) = F_{th}(1)\,N^{S-1}$ |

Quelle Effizienzmodell: Neuenschwander et al., LiM 2013 / ICALEO 2010. Anzeige in mm³/(min·W).

## Burst (ab Formelversion 1.1)
n Sub-Pulse im Abstand $\Delta t = 1/f_{burst}$ bilden einen Burst; Bursts folgen mit $f_{rep}$.
**$E_p = P_{avg}/f_{rep}$ ist die Burst-Energie** $E_{burst}$ (so misst ein Leistungsmesskopf). Burst aktiv ab n ≥ 2 (gerundet).

Annahmen: Energie gleichmäßig auf die Sub-Pulse verteilt; Sub-Pulse zeitlich getrennt ($\Delta t \gg \tau$) und im
Abtrag unabhängig (keine Abschirmung durch Plasma/Partikel, keine Wärmeakkumulation). Ansatz: Abtragsmodell pro Sub-Puls,
wie im Burst-Modell nach Neuenschwander et al. — **Quelle prüfen und Citekey ergänzen (TODO: verifizieren).**

| Größe | Formel |
|---|---|
| Energie pro Sub-Puls | $E_{sub} = E_{burst}/n$ |
| Sub-Puls-Abstand | $\Delta t = 1/f_{burst}$ |
| Burst-Dauer | $t_{burst} = (n-1)/f_{burst}$ |
| Spitzenfluenz pro Sub-Puls | $F_{0,sub} = 2E_{sub}/(\pi w_0^2) = F_{0,burst}/n$ |
| Spitzenleistung, Intensität | mit $E_{sub}$ statt $E_p$ |
| Kraterdurchmesser | wie oben mit $F_{0,sub}$ |
| Tiefe pro Burst | $z_{burst} = n\,\delta\ln(F_{0,sub}/F_{th})$ |
| Volumen pro Burst | $V_{burst} = n\,\tfrac{\pi w_0^2\delta}{4}\ln^2(F_{0,sub}/F_{th})$ |
| Spezifische Abtragsrate | $\dot V/P = \tfrac{\delta}{2F_{0,sub}}\ln^2(F_{0,sub}/F_{th})$ |
| Optimale Burst-Energie | $E_{burst,opt} = n\,e^2F_{th}\,\pi w_0^2/2$ (jeder Sub-Puls bei $F_{0,opt}$) |

Scan-Größen ($\Delta x$, $OL$, $N_{1D}$, $N_{2D}$) beziehen sich auf Bursts (Folgefrequenz $f_{rep}$). Bei Defokus gilt
wie oben $w(z)$ statt $w_0$.

## Pulspicker (ab Formelversion 1.2)
Die Quelle läuft mit der Grundfrequenz $f_{rep}$; der Pulspicker lässt jeden $N_{PP}$-ten Puls (bzw. Burst) durch
($N_{PP}$ ganzzahlig, gerundet; < 2 = kein Pulspicker). Die Pulsenergie bleibt die der Grundfrequenz.
**$P_{avg}$ ist die Leistung nach dem Pulspicker** (so misst ein Leistungsmesskopf am Werkstück).

| Größe | Formel |
|---|---|
| Effektive Repetitionsrate | $f_{eff} = f_{rep}/N_{PP}$ |
| Pulsenergie | $E_p = P_{avg}/f_{eff}$ bzw. $P_{avg} = E_p\,f_{eff}$ |
| Pulsabstand | $\Delta x = v/f_{eff}$ (damit auch $OL$, $N_{1D}$, $N_{2D}$) |
| Leistung der Quelle bei Grundfrequenz | $P_{grund} = E_p\,f_{rep}$ (Vergleich mit $P_{max}$) |

Grenzwerte $f_{rep,min/max}$ gelten für $f_{rep}$ (z. B. 300 kHz / 30 = 10 kHz ist zulässig, auch wenn 10 kHz unter
$f_{rep,min}$ liegt).

### Pulspicker-Referenzwerte (obige Eingabe + $N_{PP}$ = 4; $P_{avg}$ = 10 W nach dem Pulspicker)
| Ergebnis | Wert |
|---|---|
| $f_{eff}$ | 50 kHz |
| $E_p$ | 200 µJ |
| $P_{grund}$ | 40 W |
| $F_0$ | 74,031 J/cm² (= 4 · $F_0$ ohne Pulspicker) |
| $\Delta x$ | 20 µm |
| $OL$ | 0,23748 |
| $N_{1D}$ / $N_{2D}$ | 1,3114 / 2,7016 |

## Wärme (ab Formelversion 1.3)
Modellfreie Größenordnungen zur Einschätzung der Wärmeakkumulation, **keine Temperatur**. Ein Akkumulationsmodell folgt erst
nach Prüfung der Primärquelle. Konvention $l_{th} = \sqrt{\kappa t}$ (manche Autoren: $2\sqrt{\kappa t}$).

| Größe | Formel |
|---|---|
| Temperaturleitfähigkeit | $\kappa = \lambda_{th}/(\rho\,c_p)$ |
| Pulsperiode | $t_P = 1/f_{eff}$ |
| Diffusionslänge zwischen zwei Pulsen | $l_{th} = \sqrt{\kappa\,t_P}$ |
| Diffusionslänge während der Pulsdauer | $l_{th,\tau} = \sqrt{\kappa\,\tau}$ |
| Verhältnis | $l_{th}/w(z)$ (≪ 1: Wärme bleibt im Spot, Akkumulation möglich; > 1: verteilt sich) |
| Verweilzeit | $t_v = 2w(z)/v$ |

### Wärme-Referenzwerte (Tests mit rel. Toleranz 1e-6)
$\lambda_{th}$ = 1,38 W/(m·K), $\rho$ = 2200 kg/m³, $c_p$ = 750 J/(kg·K), $f$ = 300 kHz, $\tau$ = 290 fs, $w_0$ = 7,73 µm, $v$ = 0,6 m/s.

| Ergebnis | Wert |
|---|---|
| $\kappa$ | 8,363636·10⁻⁷ m²/s (0,8364 mm²/s) |
| $t_P$ | 3,333333 µs |
| $l_{th}$ | 1,669694 µm |
| $l_{th,\tau}$ | 0,4924890 nm |
| $l_{th}/w_0$ | 0,2160018 |
| $t_v$ | 25,76667 µs |

## Leistungskurve (ab Formelversion 1.3)
Ausnahme von Regel 2 (CLAUDE.md): Ein PWR-Versuch kann die Stützpunkte seiner Leistungskurve (Sollwert $U$ → gemessene
mittlere Leistung $P$) speichern, damit die App eine Ziel-Pulsenergie in den Sollwert umrechnet. Die Frequenz der Kurve
$f_K$ ist $f_{eff}$ des Kalibrierversuchs. Zwischen den Stützpunkten linear, **keine Extrapolation**; die Umkehrung nur bei
streng steigender Kurve. $E_p$ ist die Pulsenergie an der Quelle (wie im Versuch eingegeben, vor der Abschwächung $T$).

| Größe | Formel |
|---|---|
| Leistung beim Sollwert | $P(U)$ linear zwischen den Stützpunkten |
| Sollwert für Pulsenergie | $U = P^{-1}(E_p\,f_K)$ |
| Pulsenergie beim Sollwert | $E_p = P(U)/f_K$ |
| Abweichung Kontrollmessung | $P_{gemessen}/P_{erwartet} - 1$ |

Referenz: $U$ = 1 / 2 / 3 V → $P$ = 0,1 / 0,5 / 1,2 W, $f_K$ = 300 kHz. $E_p$ = 2 µJ → 0,6 W → $U$ = 2,142857 V;
$U$ = 2,5 V → 0,85 W → $E_p$ = 2,833333 µJ; 5 µJ (1,5 W) → außerhalb (leer).

## Parameterplan (Teilfelder, ab 0.13)
Je Objekt: Parameter = Grundeinstellung ← feste Werte ← Achswerte (siehe docs/03), dann die Formeln oben mit $f_{eff}$.
Gesetzter Pulsabstand: $v = \Delta x\,f_{eff}$. Netto-Bearbeitungszeit je Objekt (ohne Sprung-, Beschleunigungs- und
Wartezeiten):

| Objekt | Zeit |
|---|---|
| Punkt | $t = N_{\ddot u}\,N/f_{eff}$ |
| Linie (Länge $L$) | $t = N_{\ddot u}\,L/v$ |
| Quadrat (Kante $a$) | $t = N_{\ddot u}\,a^2/(v\,h)$ |

### Referenz B2-ABL-001, Teilfeld D1
$w_0$ = 7,73 µm, $f$ = 300 kHz, Quadrat $a$ = 0,4 mm, $N_{\ddot u}$ = 5, $\Delta x = h$:

| $E_p$ / $\Delta x = h$ | $F_0$ | $v$ | $OL$ | $N_{2D}$ | $t$ |
|---|---|---|---|---|---|
| 4 µJ / 2 µm | 4,261683 J/cm² | 600 mm/s | 0,8706339 | 46,92982 | 0,6666667 s |
| 8 µJ / 4 µm | 8,523366 J/cm² | 1200 mm/s | 0,7412678 | 11,73245 | 0,1666667 s |

## Auswertehilfen (Fit)
- **D²-Methode (Liu):** $D^2 = 2w_0^2\ln(E_p) - 2w_0^2\ln(E_{th})$. Lineare Regression $D^2$ gegen $\ln E_p$:
  Steigung $m = 2w_0^2 \Rightarrow w_0 = \sqrt{m/2}$; Nullstelle $\Rightarrow E_{th}$; $F_{th} = 2E_{th}/(\pi w_0^2)$.
  Ausgabe mit R² und Anzahl Punkte. Punkte mit D = 0 ausschließen.
- **Inkubation:** $\ln F_{th}(N) = \ln F_{th}(1) + (S-1)\ln N$ → lineare Regression.

## Test-Referenzwerte (Vitest, rel. Toleranz 1e-3)
Eingabe: $P=10$ W, $f_{rep}=200$ kHz, $\tau=900$ fs, $\lambda=1030$ nm, $M^2=1{,}2$, $f=100$ mm, $w_L=3$ mm,
$v=1$ m/s, $h=10$ µm, $F_{th}=0{,}2$ J/cm², $\delta=20$ nm.

| Ergebnis | Wert |
|---|---|
| $E_p$ | 50 µJ |
| $w_0$ | 13,114 µm |
| $z_R$ | 437,15 µm |
| $F_0$ | 18,508 J/cm² |
| $P_{pk}$ | 52,19 MW |
| $I_0$ | 1,9319·10¹³ W/cm² |
| $w(2z_R)$ | 29,325 µm |
| $F_0(2z_R)$ | 3,7016 J/cm² (= F_0/5) |
| $\Delta x$ | 5,0 µm |
| $OL$ | 0,80937 |
| $N_{1D}$ | 5,2457 |
| $N_{2D}$ | 10,806 |
| $D$ (Krater) | 39,464 µm |
| $z_{abl}$ | 90,553 nm |
| $V_p$ | 5,5380·10⁻¹⁷ m³ (55,38 µm³) |
| $\dot V/P$ | 0,066457 mm³/(min·W) |
| $F_{0,opt}$ | 1,4778 J/cm² |
| $(\dot V/P)_{max}$ | 0,16240 mm³/(min·W) |
| $E_{p,opt}$ | 3,9924 µJ → $T$ = 0,079848 |
| $F_{th}(N=100)$ bei $S=0{,}8$ | 0,079621 J/cm² |

### Burst-Referenzwerte (obige Eingabe + n = 4, $f_{burst}$ = 40 MHz)
| Ergebnis | Wert |
|---|---|
| $E_{sub}$ | 12,5 µJ |
| $\Delta t$ / $t_{burst}$ | 25 ns / 75 ns |
| $F_{0,sub}$ | 4,627 J/cm² (= $F_0$/4) |
| $P_{pk}$ (Sub-Puls) | 13,048 MW |
| $I_0$ (Sub-Puls) | 4,8297·10¹² W/cm² |
| $D$ | 32,872 µm |
| $z_{burst}$ | 251,31 nm |
| $V_{burst}$ | 106,64 µm³ |
| $\dot V/P$ | 0,12796 mm³/(min·W) |
| $E_{burst,opt}$ | 15,970 µJ → $T$ = 0,31939 |

Zusätzliche Tests: D²-Fit mit synthetischen Daten aus obigem $w_0$/$F_{th}$ muss beide Werte reproduzieren;
Kantenfälle ($F_0 \le F_{th}$ → Krater = 0, keine NaN; Division durch 0 → `undefined` + UI-Hinweis).
