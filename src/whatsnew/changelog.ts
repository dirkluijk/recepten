/** What changed, in plain words for the people who use the app. Newest first. */
export interface ChangelogDay {
  date: string; // ISO date
  items: string[];
}

export const changelog: ChangelogDay[] = [
  {
    date: "2026-12-13",
    items: [
      "Bij het plannen zie je bij een recept wanneer jullie het voor het laatst aten. En is er onder het veld weinig ruimte, dan klappen de suggesties naar boven open.",
      "Restjes uit de vriezer plan je nu met een aantal, bijvoorbeeld 1 van 3 porties. In de vriezer staat dan 'gepland 1 van 2', en je plant nooit meer dan er ligt.",
      "Op Android blijft de donkere weergave netjes, ook de balk bovenin, en de tabbalk blijft mooi boven de knoppen van je telefoon.",
      "Het weekmenu laadt rustig: de pagina en de tabbalk blijven staan terwijl het menu binnenkomt.",
      "Onderaan Mijn zie je welke versie je hebt. Staat er een nieuwe klaar, dan zie je dat daar ook en tik je op Vernieuwen.",
      "Het weekmenu heeft nu ook Inspiratie en Vriezer: ideetjes om te proberen, makkelijke gerechten zonder recept en wat er nog in de vriezer ligt.",
      "Bij het plannen komen je ideetjes, makkelijke gerechten en wat er in de vriezer ligt vanzelf langs. Wat gepland is krijgt een groen labeltje, de vriezer telt na het eten vanzelf af, en van een ideetje dat goed beviel maak je met één tik een recept.",
      "Er is nu ook een donkere weergave, fijn voor 's avonds. Kies bij Mijn onder Weergave voor licht, donker, of laat het meegaan met je telefoon.",
      "Beheer heet nu Mijn. Op een groot scherm staat je initiaal rechtsboven.",
      "Tik op het hoofdstuk bij een recept en je ziet alle recepten uit dat hoofdstuk.",
      "De knop op een recept zegt nu wat je gaat doen: koken, bakken, bereiden of mixen.",
      "Een hartje in de titel, en als je ingelogd bent een persoonlijke groet.",
      "En dit logboekje, zodat je ziet wat er nieuw is.",
    ],
  },
  {
    date: "2026-12-12",
    items: [
      "Het weekmenu is er: deze en volgende week, een hele week in één keer plannen, terugkijken wat jullie aten en een thema per dag.",
      "Je kunt inloggen met een passkey en dan zelf recepten toevoegen, aanpassen of verwijderen.",
      "Koken in het donker: één stap per scherm, ingrediënten afvinken, en je scherm blijft aan.",
      "Recepten kunnen een foto krijgen. Maak er zelf een, of laat er een bedenken en kies of je hem wilt houden.",
      "Deel een recept met een link, druk het af of bewaar het als PDF. Dat kan ook met het hele boek.",
      "Het label Tijdrovend is terug, met een schuifje 'Niet tijdrovend' bij de filters.",
      "Beheer staat als eigen tab onderaan, met je account erin.",
      "Alles beweegt wat zachter: vensters schuiven omhoog en pagina's schuiven in.",
      "'Offline' zie je alleen nog als je echt geen internet hebt.",
      "Je kunt de app op je beginscherm zetten. Is er een nieuwe versie, dan ververs je als het jou uitkomt.",
      "Op de iPhone opent Zoeken meteen het toetsenbord, en er zoomt niets meer vanzelf in.",
    ],
  },
];

const seenKey = "whats-new-seen";

/** Changes when a day or a line is added, so new lines on the same day bring the dot back. */
export const latestMarker = `${changelog[0]?.date ?? ""}#${changelog[0]?.items.length ?? 0}`;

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
  } catch {
    // Private mode without storage: the dot just stays.
  }
}
