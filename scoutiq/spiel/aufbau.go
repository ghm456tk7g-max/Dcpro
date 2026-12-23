package spiel

// Wo was steht. Alle Angaben in Bytes ab der Adresse des Spielers (Teilobjekt ACTUAL_PLAYER).
const (
	lagePlayer = 0x288 // Teilobjekt ACTUAL_PLAYER in einem Spieler
	lageStab   = 0x380 // dasselbe in einem Spieler, der auch Trainer ist
	lageMensch = 0x468

	stabVersatz = lageStab - lagePlayer // bei ihnen liegen die Felder vor dem Teilobjekt entsprechend früher

	pStatistik = -0x180 // vor stabVersatz
	pPosition  = -0x138 // 15 Werte
	pAttribute = -0x129 // 54 Werte
	pGroesse   = -0x5A
	pWert      = -0x54
	pNummer    = 8 // laufende Nummer im Spielstand, steht auch in der Statistik
	pUID       = 0xC
	pUID2      = 0x10
	pVollname  = 0x40
	pVorname   = 0x50
	pNachname  = 0x58
	pRufname   = 0x60
	pNation    = 0x68
	pGeburt    = 0x88
	pVertrag   = 0xA8
	pLeihe     = 0xB0
	pHeute     = 0x11C

	blockVon = -0x180 - stabVersatz
	blockBis = 0x120

	vTeam, vGehalt, vEnde, vGroesse = 0x10, 0x20, 0x48, 0x50
	lTeam, lStart, lEnde, lGroesse  = 0x10, 0x44, 0x48, 0x50

	tVerein, tListe, tListeEnde, tArt, tNummer, tLiga = 0x30, 0x38, 0x40, 0x2C, 0x28, 0x50

	uhrDatum = 0x7F4
	sStart   = 0x20 // ab hier stehen die Zeiger auf die Wettbewerbe
	sBesitz  = 0x40 // Nummer des Spielers (pNummer), zur Kontrolle
)

// Bekannte Versionen von FM27. Alle haben denselben Aufbau.
var versionen = map[string]string{
	"6AF5C8C6-179AD000": "FM27 27.1.0 (Microsoft Store)",
	"6AE8CF77-17969000": "FM27 0.9.2435.0",
	"6AE563A1-175DA000": "FM27 0.9.2409.0",
	"6ADFB11C-19E69000": "FM27, frühe Version",
}

// Welche Spiele zählen? wo ist der Zeiger auf die fertige Summe, teile sind die einzelnen Wettbewerbe.
type Umfang struct {
	wo    int
	teile []int
}

var Umfaenge = map[string]Umfang{
	"pflicht":     {0x28, []int{0x08, 0x10, 0x18}},
	"liga":        {0x08, []int{0x08}},
	"pokal":       {0x10, []int{0x10}},
	"kontinental": {0x18, []int{0x18}},
	"alles":       {0x30, []int{0x00, 0x08, 0x10, 0x18, 0x20}},
}

// Attribute in der Reihenfolge des Spiels. Leer: versteckt, wird nicht gelesen.
var attribute = [54]string{"flanken", "dribbling", "abschluss", "kopfball", "weitschuesse", "deckung", "ohneball", "passen", "elfmeter", "tackling", "uebersicht",
	"fangen", "hohebaelle", "strafraum", "kommunikation", "abschlag", "abwurf", "antizipation", "entscheidungen", "eins", "stellungsspiel", "reflexe",
	"ballannahme", "technik", "", "", "flair", "ecken", "teamwork", "einsatz", "einwuerfe", "exzentrik", "herauslaufen", "fausten",
	"antritt", "freistoesse", "kraft", "ausdauer", "tempo", "sprung", "fuehrung", "", "balance", "mut", "", "aggressivitaet", "beweglichkeit",
	"", "", "", "fitness", "entschlossenheit", "nerven", "konzentration"}

const (
	attrLinks, attrRechts = 24, 25
	torwart               = 0
	beherrscht            = 15 // ab diesem Wert spielt er die Position
)

// Zeile einer Statistik: 0x20 Bytes, die ersten 8 zeigen auf den ausführlichen Teil.
const (
	zNotenSumme = 0x08 // u16
	zMinuten    = 0x0A // u16
	zStart      = 0x0C
	zEin        = 0x0D
	zBewertet   = 0x0E
	zTore       = 0x0F
	zVorlagen   = 0x10
	zGegentore  = 0x11
	zElfer      = 0x12
	zElferTore  = 0x13
	zSpielerDes = 0x14
	zRot        = 0x15
	zGelb       = 0x16
	zZuNull     = 0x17
	zeileLaenge = 0x20
)

// Ausführlicher Teil: 0x78 Bytes, alles u16. Bei Torhütern haben einige Felder eine andere Bedeutung.
const (
	aPassV      = 0x08
	aPass       = 0x0A
	aZwkV       = 0x0C // Torwart: Elfmeter gegen ihn
	aZwk        = 0x0E // Torwart: gehaltene Elfmeter
	aKopfV      = 0x10 // Torwart: Paraden
	aKopf       = 0x12 // Torwart: Paraden
	aDribbling  = 0x14
	aFoul       = 0x16
	aGefoult    = 0x18
	aSchuss     = 0x1A
	aAufsTor    = 0x1C
	aStrecke    = 0x2E // Zehntel Kilometer
	aAbseits    = 0x30
	aParadeTipp = 0x32
	aFlankeSp   = 0x34 // Torwart: siehe torwartWerte
	aSchluessel = 0x36
	aZwkWichtig = 0x38
	aKopfWicht  = 0x3A
	aAbgefangen = 0x3C
	aChancen    = 0x3E
	aBlock      = 0x40
	aBallweg    = 0x44
	aBallgewinn = 0x46
	aXG         = 0x48 // Hundertstel
	aXA         = 0x4A // Hundertstel
	aKlaerung   = 0x4C
	aFlankeSpV  = 0x5A
	aSchussFern = 0x5C
	aXGP        = 0x5E // Hundertstel, mit Vorzeichen
	aSprint     = 0x60
	aProgressiv = 0x64
	aPresV      = 0x66
	aPres       = 0x68
	aSchlSpiel  = 0x6A
	aXGoE       = 0x6C // Hundertstel, ohne Elfmeter
	aFlankeV    = 0x70
	aFlanke     = 0x72
	aSchussBlk  = 0x74
	ausfLaenge  = 0x78
)

const keinWert = 300_000_000 // steht bei Spielern, für die das Spiel keinen Marktwert nennt
