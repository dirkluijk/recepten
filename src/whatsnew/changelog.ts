/** What changed, in plain words for the people who use the app. Newest day and time first. */
export interface ChangelogItem {
  /** Dutch time (hh:mm) of the change; for a bundled line the latest change. */
  time: string;
  text: string;
}

export interface ChangelogDay {
  date: string; // ISO date
  items: ChangelogItem[];
}

export const changelog: ChangelogDay[] = [
  {
    date: "2026-12-31",
    items: [
      {
        time: "21:54",
        text: "Op de boodschappenlijst zie je bij elke regel welk Picnic-product erbij hoort. Ontbreekt er een, dan kies je ze met Kies nu één voor één, en Naar Picnic vraagt er eerst naar.",
      },
      {
        time: "21:14",
        text: "Bij een gekoppeld recept kies je in de editor zelf maken of kant-en-klaar. Op de boodschappenlijst staat bij die ingrediënten voor welk recept ze zijn, en zet je het per week om.",
      },
      {
        time: "21:09",
        text: "In Mijn › Boodschappen zie je onder Picnic alle gekoppelde producten op een rij. Je kunt er zoeken, een product wisselen of een koppeling wissen, en dat weer ongedaan maken.",
      },
      {
        time: "21:05",
        text: "Staat er een saus met een eigen recept in een gerecht, dan komen de ingrediënten van die saus nu op de boodschappenlijst. Koop je hem liever kant-en-klaar, dan blijft het één regel.",
      },
      {
        time: "20:03",
        text: "Slim koppelen in Mijn › Boodschappen: de app kijkt in jullie laatste Picnic-bestellingen en stelt per ingrediënt het product voor dat jullie kochten. Vink aan wat klopt en leg het in één keer vast.",
      },
      {
        time: "19:41",
        text: "Met Naar Picnic zet je de boodschappen van de week in één keer in jullie Picnic-mandje. Je ziet eerst per regel het product en het aantal, en haalt weg wat niet hoeft. Bestellen doe je daarna zelf in Picnic.",
      },
      {
        time: "18:56",
        text: "Tik op een regel in de boodschappen en kies het Picnic-product dat erbij hoort. Wat jullie eerder kochten staat bovenaan. De keuze geldt voor jullie allebei, elke week.",
      },
      {
        time: "18:56",
        text: "Staat volgende week helemaal vol, dan brengt een knop je meteen naar de boodschappen.",
      },
      {
        time: "18:30",
        text: "In Mijn › Boodschappen koppel je nu het Picnic-account van het huis, met je e-mailadres, wachtwoord en de code uit de sms. Het geldt voor iedereen hier. Het wachtwoord bewaart de app niet.",
      },
      {
        time: "18:13",
        text: "Staan er nog geen recepten op het menu, dan brengt de boodschappenlijst je met één knop naar die week in het weekmenu.",
      },
      {
        time: "17:42",
        text: "De voorraadkast heet nu vaste voorraad: alles wat altijd in huis is, ook als het in de koelkast of vriezer ligt.",
      },
      {
        time: "17:28",
        text: "De boodschappenlijst staat nu per soort product, zoals groente en fruit of zuivel. Afvinken in de winkel doe je op je eigen telefoon. Tik op een regel om de soort te kiezen, hem in de voorraadkast te zetten of deze week over te slaan.",
      },
      {
        time: "17:11",
        text: "Ga je vanuit het weekmenu naar een recept en weer terug, dan sta je weer precies waar je was, ook als vandaag onderaan de week staat.",
      },
      {
        time: "17:00",
        text: "Nieuw onder Weekmenu: Boodschappen. De lijst voor een week komt uit de recepten op het menu, opgeteld per ingrediënt. Vaste boodschappen staan elke week bovenaan, wat in de voorraadkast staat zie je bij Even checken. Haal je een regel weg voor deze week, dan is hij ook weg voor de rest van het huis. Met Kopieer lijst plak je de lijst waar je wilt. Vaste boodschappen en de voorraadkast pas je aan in Mijn.",
      },
    ],
  },
  {
    date: "2026-12-28",
    items: [
      {
        time: "15:48",
        text: "Het icoon in je browsertab past zich aan licht en donker aan. Op de iPhone is het icoon op je beginscherm nu donker.",
      },
      {
        time: "15:35",
        text: "Nieuw app-icoon: een open boek met een hartje en een lepel. Staat de app al op je iPhone, zet hem dan opnieuw op je beginscherm om het te zien.",
      },
    ],
  },
  {
    date: "2026-12-22",
    items: [
      {
        time: "18:57",
        text: "De terugknop op een recept brengt je terug naar waar je vandaan kwam, zoals het vorige recept of het weekmenu, op dezelfde plek. Open je een gedeelde link, dan ga je naar het receptenboek.",
      },
      {
        time: "17:45",
        text: "Een ingrediënt kan nu naar een ander recept linken, zoals een saus met een eigen recept. Kies Koppel aan recept bij het ingrediënt. Op de receptpagina en bij het koken tik je dan zo door, en in de PDF staat de pagina erbij.",
      },
    ],
  },
  {
    date: "2026-12-18",
    items: [
      {
        time: "10:55",
        text: "Een recept van een link is rustiger: je ziet dat het recept gelezen wordt, bij een probleem staat erbij wat je kunt doen, en de regels om na te kijken zijn geel gemarkeerd.",
      },
      {
        time: "10:45",
        text: "Nieuw recept kan nu ook van een link. Plak het adres van een receptpagina en je krijgt een voorstel in het Nederlands, met de hoeveelheden van de pagina. Kijk het na en bewaar het zelf. Onder het recept staat daarna de bron.",
      },
    ],
  },
  {
    date: "2026-12-17",
    items: [
      {
        time: "11:07",
        text: "Een recept voor later haal je nu ook in Ideetjes van de lijst, met het kruisje op de rij. Even spijt? Tik op Ongedaan maken.",
      },
      {
        time: "10:49",
        text: "Nieuw in het dagblad: Blader. Kies voor een dag uit recepten, de vriezer en ideetjes, of laat Verras me iets kiezen. Klaar zet alles in de dag.",
      },
      {
        time: "10:45",
        text: "Zin in een recept, maar nog niet deze week? Tik op Voor later en het staat bij Ideetjes. Van daaruit open je het recept, en na het eten verdwijnt het van de lijst.",
      },
      {
        time: "10:30",
        text: "Ideetjes en makkelijke gerechten hebben nu een knop Plan, net als de vriezer. Kies een dag en het staat op het weekmenu.",
      },
      {
        time: "09:47",
        text: "Je eigen opmerkingen bij een recept kun je nu ook bewerken, met het potloodje ernaast. De opmerkingen en het formulier zien er rustiger uit.",
      },
      {
        time: "09:30",
        text: "Schrijft de ander een opmerking bij een recept, dan krijg je een melding. Tik erop en je staat bij de opmerkingen. Uitzetten kan per apparaat in Mijn > Meldingen.",
      },
    ],
  },
  {
    date: "2026-12-16",
    items: [
      {
        time: "22:42",
        text: "Op de computer vind je Wat is er nieuw nu ook in het menu achter je initiaal.",
      },
      {
        time: "22:30",
        text: "Onder een recept staat nu Opmerkingen, alleen voor jullie twee: wanneer je het at, een snelle reactie en wat je de volgende keer anders doet.",
      },
      {
        time: "22:11",
        text: "De dobbelsteen zegt niet meer dat jullie iets nog nooit aten. Weten we het niet, dan staat er: al een tijd niet gegeten.",
      },
      {
        time: "21:37",
        text: "Een drankje drink je: bij Dranken vraagt de begroeting wat we drinken, en de dobbelsteen en de receptpagina zeggen gedronken. Bij Desserts vragen we wat we snoepen.",
      },
      {
        time: "21:20",
        text: "Verras me kiest nu tussen Maaltijd, Toetje en Drankje. Hij begint altijd bij Maaltijd, en sauzen komen nooit voorbij. In Mijn zet je per hoofdstuk bij welk moment het hoort.",
      },
      {
        time: "20:25",
        text: "Nieuw in Inspiratie: Verras me. Rol de dobbelsteen en hij kiest iets dat jullie al even niet aten, een recept, ideetje of makkelijk gerecht. Zet het meteen op het weekmenu of rol nog eens.",
      },
      {
        time: "20:22",
        text: "Je kunt de recepten in een hoofdstuk zelf op volgorde zetten: Mijn, Receptenboek, Volgorde. Sleep een recept of gebruik de pijltjes. Het overzicht, het boek en de PDF volgen jouw volgorde.",
      },
      {
        time: "20:09",
        text: "Vul je de laatste lege dag van deze of volgende week, dan krijg je een klein feestje met confetti. Eén keer per week, en niet als je telefoon minder beweging wil.",
      },
      {
        time: "08:59",
        text: "In de vriezer op een smalle telefoon blijft de naam nu goed leesbaar: de hoeveelheid en Plan staan er dan op een eigen regel onder.",
      },
    ],
  },
  {
    date: "2026-12-15",
    items: [
      {
        time: "17:15",
        text: "Het kader om vandaag in het weekmenu is weer heel, ook aan de onderkant.",
      },
      {
        time: "10:55",
        text: "Klik op een computer op je initiaal rechtsboven voor een klein menu: kies licht of donker, of ga naar je account, meldingen of beheer.",
      },
      {
        time: "10:38",
        text: "Op een computer of tablet staat bovenin nu een balk met Receptenboek en Weekmenu, zodat je altijd ziet waar je bent en met één klik wisselt.",
      },
      {
        time: "10:11",
        text: "In Mijn staat bij Receptenboek nu Koppelingen. Daar laat je AI in één keer de losse ingrediënten van alle recepten aan een stap koppelen, en met één knop haal je alle AI-koppelingen weer weg.",
      },
      {
        time: "10:00",
        text: "Staat een ingrediënt nog bij geen stap, tik dan op 'Stel koppelingen voor'. AI kiest de stap, jij kijkt het na, en bij Bewaar blijft het staan. Zo'n koppeling heeft een klein AI-labeltje.",
      },
      {
        time: "09:34",
        text: "Bij het bewerken van een recept zie je onder elke stap welke ingrediënten erbij horen in de kookmodus. Tik erop om ze zelf aan of uit te zetten, en bovenaan staat wat nog bij geen stap hoort.",
      },
      {
        time: "09:13",
        text: "De app opent nu op het weekmenu als je bent ingelogd. Liever het receptenboek? Kies het bij Mijn onder Weergave, bij Openen op. Een gedeelde receptlink opent gewoon op het recept.",
      },
      {
        time: "08:50",
        text: "Zegt een stap in de kookmodus 'alles behalve de bacon' of 'zonder olie', dan hoort de bacon of de olie daar ook niet meer bij.",
      },
    ],
  },
  {
    date: "2026-12-14",
    items: [
      {
        time: "20:08",
        text: "Typ je bij een dag in het weekmenu een gerecht op je telefoon, dan schuift het venster helemaal omhoog. Je ziet dan veel meer suggesties boven het toetsenbord, met bovenin nog de dag en wie er eet.",
      },
      {
        time: "13:14",
        text: "Zegt een stap in de kookmodus 'voeg alles toe' of 'meng de droge ingrediënten', dan zie je nu ook welke ingrediënten dat zijn.",
      },
      {
        time: "12:36",
        text: "Hernoem je een eenheid of haal je een label weg op Mijn, dan zie je dat terug in de geschiedenis van de recepten die het raakt, met de reden erbij.",
      },
      {
        time: "12:20",
        text: "In het boek blijven de pagina's ook in de donkere weergave wit, met goed leesbare kleuren.",
      },
      {
        time: "12:15",
        text: "In de kookmodus horen nu ook de ingrediënten bij een stap als die stap 'de andere ingrediënten' zegt. En tomaat of tomaten, ei of eieren: hij vindt ze allebei.",
      },
      {
        time: "12:13",
        text: "In de geschiedenis van een recept kun je een oudere versie terugzetten. De versie van daarvoor blijft bewaard, en een foto gaat niet mee terug.",
      },
      {
        time: "12:11",
        text: "De link naar de geschiedenis van een recept staat nu onderaan, onder de bereiding. Zo blijven de knoppen bovenaan rustig.",
      },
      {
        time: "12:11",
        text: "Het hele boek past nu ook op je telefoon: niets loopt meer van de pagina af, in licht en donker.",
      },
      {
        time: "12:09",
        text: "Op Mijn bij Meldingen kies je nu per apparaat of je de melding om volgende week te plannen wilt, en op welke dag en hoe laat. De vriezerherinnering zet je daar los van aan of uit.",
      },
      {
        time: "12:06",
        text: "In de kookmodus vindt een stap vaker de ingrediënten die erbij horen, ook als de lijst roomboter zegt en de stap boter.",
      },
      {
        time: "12:05",
        text: "Zet je iets uit de vriezer op een dag die al voorbij is, dan telt dat nu meteen mee. Zo kun je de laatste portie niet ook nog op een andere dag zetten.",
      },
      {
        time: "11:57",
        text: "Bij elk recept staat voor wie mag bewerken een knop Geschiedenis: je ziet wie het wanneer aanpaste en wat er veranderde.",
      },
      {
        time: "11:18",
        text: "In de Vriezer staat bij elk gerecht een knop Plan. Kies een dag, en bij iets met een aantal hoeveel porties; het komt meteen op het weekmenu en ontdooit daar.",
      },
      {
        time: "11:14",
        text: "Bij het bewerken van een recept past de eenheid weer in zijn vakje, ook langere zoals stengels of blaadjes. Op een telefoon staat de naam van het ingrediënt nu op een eigen regel.",
      },
      {
        time: "11:00",
        text: "Pin een ideetje vast en het staat bovenaan bij Inspiratie, en komt bij het plannen als eerste langs.",
      },
      {
        time: "10:48",
        text: "Op een smaller computerscherm staat de knop bovenin er nu als 'Nieuw' op één regel, in plaats van over twee regels.",
      },
      {
        time: "10:47",
        text: "Ga je op Mijn van de ene pagina naar de andere, dan blijft de melding 'bewaard' van de vorige pagina niet meer staan.",
      },
      {
        time: "10:45",
        text: "Zet je iets uit de vriezer op de week, dan ontdooit het even zichtbaar op het bord en zie je eronder hoeveel er nog in de vriezer ligt.",
      },
      {
        time: "10:45",
        text: "Plan volgende week past weer op een smalle telefoon: wie er eet, de gasten en het veld voor een gerecht staan weer netjes in de kaart van elke dag.",
      },
      {
        time: "10:39",
        text: "Mijn is opgeruimd: een kort menu met Account, Meldingen, Weergave, Receptenboek en Over de app. Hoofdstukken, labels, eenheden, dagthema's, foto's en de vriezerherinnering hebben nu elk een eigen pagina, en het receptenboek als PDF staat er ook.",
      },
      {
        time: "10:37",
        text: "Staat volgende week nog niet helemaal op het weekmenu, dan krijg je woensdagochtend een melding om te plannen. Dat gebeurt op elk apparaat waar de herinneringen op Mijn aanstaan.",
      },
      {
        time: "10:34",
        text: "'Zet op het weekmenu' opent nu meteen op volgende week. Deze week staat er met één tik naast.",
      },
      {
        time: "10:33",
        text: "Hier staat nu ook wat er zondagavond nog veranderde.",
      },
    ],
  },
  {
    date: "2026-12-13",
    items: [
      {
        time: "22:41",
        text: "Het weekmenu kreeg een eigen sfeer: de week staat op een krijtbord, de vriezer is ijsblauw en ideetjes en makkelijke gerechten hebben de kleur van een briefje.",
      },
      {
        time: "22:23",
        text: "Het weekmenu verspringt niet meer tijdens het laden, ook niet als je naar een andere week gaat.",
      },
      {
        time: "22:15",
        text: "De balk 'Plan volgende week' staat nu onder de dagen, zodat er niets meer opschuift als hij verschijnt.",
      },
      {
        time: "20:49",
        text: "Op een smalle Android-telefoon past het overzicht weer: de titel op één regel en de tabbalk in beeld.",
      },
      {
        time: "20:02",
        text: "Na een vriezerherinnering staat er een bolletje op het app-icoon; dat gaat weg als je het weekmenu opent. Lukt aanzetten niet, dan zie je waarom, en log je uit, dan stopt de herinnering op die telefoon.",
      },
      {
        time: "19:58",
        text: "Op Mijn kun je per telefoon een herinnering aanzetten om iets uit de vriezer te halen: de avond ervoor of 's ochtends, op een uur dat jou past. Op de iPhone doe je dat vanuit de app op je beginscherm.",
      },
      {
        time: "19:28",
        text: "Bij het plannen zie je bij een recept wanneer jullie het voor het laatst aten. En is er onder het veld weinig ruimte, dan klappen de suggesties naar boven open.",
      },
      {
        time: "19:23",
        text: "Nieuwe pagina's beginnen bovenaan, en met terug kom je weer precies waar je was.",
      },
      {
        time: "19:23",
        text: "Bij 'Zet op het weekmenu' zie je per dag meteen wat er al gepland staat.",
      },
      {
        time: "09:42",
        text: "Onderaan Mijn zie je welke versie je hebt. Staat er een nieuwe klaar, dan zie je dat daar ook en tik je op Vernieuwen.",
      },
      {
        time: "09:40",
        text: "Op Android blijft de donkere weergave netjes, ook de balk bovenin, en de tabbalk blijft mooi boven de knoppen van je telefoon.",
      },
      {
        time: "09:39",
        text: "Restjes uit de vriezer plan je nu met een aantal, bijvoorbeeld 1 van 3 porties. In de vriezer staat dan 'gepland 1 van 2', en je plant nooit meer dan er ligt.",
      },
      {
        time: "09:33",
        text: "Het weekmenu laadt rustig: de pagina en de tabbalk blijven staan terwijl het menu binnenkomt.",
      },
      {
        time: "01:36",
        text: "Een hartje in de titel, en als je ingelogd bent een persoonlijke groet.",
      },
      {
        time: "01:29",
        text: "Er is nu ook een donkere weergave, fijn voor 's avonds. Kies bij Mijn onder Weergave voor licht, donker, of laat het meegaan met je telefoon.",
      },
      {
        time: "01:25",
        text: "Het weekmenu heeft nu ook Inspiratie en Vriezer: ideetjes om te proberen, makkelijke gerechten zonder recept en wat er nog in de vriezer ligt.",
      },
      {
        time: "01:24",
        text: "Beheer heet nu Mijn. Op een groot scherm staat je initiaal rechtsboven.",
      },
      {
        time: "01:16",
        text: "Bij het plannen komen je ideetjes, makkelijke gerechten en wat er in de vriezer ligt vanzelf langs. Wat gepland is krijgt een groen labeltje, de vriezer telt na het eten vanzelf af, en van een ideetje dat goed beviel maak je met één tik een recept.",
      },
      { time: "01:09", text: "Dit logboekje, zodat je ziet wat er nieuw is." },
      {
        time: "00:59",
        text: "De knop op een recept zegt nu wat je gaat doen: koken, bakken, bereiden of mixen.",
      },
      {
        time: "00:54",
        text: "Tik op het hoofdstuk bij een recept en je ziet alle recepten uit dat hoofdstuk.",
      },
    ],
  },
  {
    date: "2026-12-12",
    items: [
      {
        time: "21:50",
        text: "Het weekmenu is er: deze en volgende week, een hele week in één keer plannen, terugkijken wat jullie aten en een thema per dag.",
      },
      { time: "21:49", text: "Beheer staat als eigen tab onderaan, met je account erin." },
      {
        time: "20:51",
        text: "Je kunt de app op je beginscherm zetten. Is er een nieuwe versie, dan ververs je als het jou uitkomt.",
      },
      {
        time: "20:22",
        text: "Recepten kunnen een foto krijgen. Maak er zelf een, of laat er een bedenken en kies of je hem wilt houden.",
      },
      {
        time: "20:11",
        text: "Op de iPhone opent Zoeken meteen het toetsenbord, en er zoomt niets meer vanzelf in.",
      },
      {
        time: "20:04",
        text: "Deel een recept met een link, druk het af of bewaar het als PDF. Dat kan ook met het hele boek.",
      },
      { time: "19:56", text: "'Offline' zie je alleen nog als je echt geen internet hebt." },
      {
        time: "19:47",
        text: "Alles beweegt wat zachter: vensters schuiven omhoog en pagina's schuiven in.",
      },
      {
        time: "19:37",
        text: "Koken in het donker: één stap per scherm, ingrediënten afvinken, en je scherm blijft aan.",
      },
      {
        time: "19:15",
        text: "Je kunt inloggen met een passkey en dan zelf recepten toevoegen, aanpassen of verwijderen.",
      },
      {
        time: "18:38",
        text: "Het label Tijdrovend is terug, met een schuifje 'Niet tijdrovend' bij de filters.",
      },
    ],
  },
];

const seenKey = "whats-new-seen";

/** Changes when a day or a line is added, so new lines on the same day bring the dot back. */
export const latestMarker = `${changelog[0]?.date ?? ""}#${changelog[0]?.items.length ?? 0}`;

/**
 * The headline of the card on the book and the week menu. Change it, with the date of the news it
 * points to, when something big is worth a card of its own.
 */
export const spotlight = { date: "2026-12-31", text: "boodschappen en Picnic" };

const cardKey = "whats-new-card";
const cardDays = 7;

/** The card shows once per spotlight, while it is unread and at most a week old. */
export function showNewsCard(now = new Date()): boolean {
  const age = (now.getTime() - new Date(`${spotlight.date}T00:00:00`).getTime()) / 86_400_000;
  if (age < 0 || age >= cardDays + 1 || !hasUnseen()) return false;
  try {
    return localStorage.getItem(cardKey) !== spotlight.date;
  } catch {
    return false;
  }
}

export function dismissNewsCard() {
  try {
    localStorage.setItem(cardKey, spotlight.date);
  } catch {
    // Without storage the card just comes back next time.
  }
}

export function hasUnseen(): boolean {
  try {
    return localStorage.getItem(seenKey) !== latestMarker;
  } catch {
    return false;
  }
}

export function markSeen() {
  try {
    localStorage.setItem(seenKey, latestMarker);
    localStorage.setItem(cardKey, spotlight.date);
  } catch {
    // Private mode without storage: the dot just stays.
  }
}
