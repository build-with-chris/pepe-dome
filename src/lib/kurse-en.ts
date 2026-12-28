/**
 * Englische Kurstexte.
 *
 * Kurse haben in der Datenbank nur deutsche Texte. Die Übersetzung hängt hier
 * am genauen deutschen Wortlaut, nicht am Kurs. Ändert jemand den Text im
 * Admin, passt der Schlüssel nicht mehr und die englische Seite zeigt den neuen
 * deutschen Text. Das ist besser als eine Übersetzung, die nicht mehr stimmt.
 *
 * Ohne Prisma, damit auch Client-Komponenten die Datei nutzen können.
 */

import type { Kurs, Kursprogramm } from './course-types'

const EN: Record<string, string> = {
  // Luftakrobatik Bambinis
  'Luftakrobatik Bambinis': 'Aerial Acrobatics for Little Ones',
  '4 bis 7 Jahre · mit Aircrobatics': 'Ages 4 to 7 · with Aircrobatics',
  'Für Kinder von 4 bis 7': 'For children aged 4 to 7',
  'Kinder von 4 bis 7 Jahren': 'Children aged 4 to 7',
  'Luftakrobatik für die Kleinen, geführt von Aircrobatics. An Trapez, Reifen und Vertikaltuch klettern, hängen und schaukeln, spielerisch und in kleinen Schritten.':
    'Aerial acrobatics for little ones, led by Aircrobatics. Climbing, hanging and swinging on the trapeze, hoop and silks, playfully and in small steps.',
  'Erste Figuren am Trapez': 'First figures on the trapeze',
  'Klettern und Hängen am Vertikaltuch': 'Climbing and hanging on the silks',
  'Schaukeln und Drehen im Reifen': 'Swinging and spinning in the hoop',
  'Körpergefühl, Kraft und Mut in der Höhe': 'Body awareness, strength and courage up high',
  'Bei Aircrobatic Studios buchen': 'Book with Aircrobatic Studios',
  'Aircrobatics-Kurse werden direkt über Aircrobatic Studios gebucht, nicht hier.':
    'Aircrobatics classes are booked directly with Aircrobatic Studios, not here.',

  // Luftakrobatik
  Luftakrobatik: 'Aerial Acrobatics',
  'Jugendliche · mit Aircrobatics': 'Teens · with Aircrobatics',
  'Für Jugendliche': 'For teens',
  'Jugendliche, alle Levels': 'Teens, all levels',
  'Luftakrobatik-Training für Jugendliche, geführt von Aircrobatics. Trapez, Aerial Hoop und Vertikaltuch. Technik, Kraftaufbau und erste Choreografien in der Höhe.':
    'Aerial acrobatics training for teens, led by Aircrobatics. Trapeze, aerial hoop and silks. Technique, strength building and first choreographies in the air.',
  'Trapez-Grundlagen': 'Trapeze basics',
  'Aerial Hoop & Vertikaltuch': 'Aerial hoop & silks',
  'Kraft, Beweglichkeit & Körperspannung': 'Strength, flexibility & body tension',
  'Erste Figuren und Sequenzen': 'First figures and sequences',
  'Artistin hängt am Aerial Hoop und streckt ein Bein zur Seite':
    'Aerialist hanging from an aerial hoop with one leg stretched out to the side',
  'Artistin im Spagat am Vertikaltuch vor einer Hauswand':
    'Aerialist in the splits on silks in front of a building',

  // Capoeira Workout
  'Erwachsene · Schnupperkurs + 4er-Kurs · mit Dayela': 'Adults · trial class + 4-class course · with Dayela',
  'Für Erwachsene, alle Level': 'For adults, all levels',
  'Erwachsene, alle Levels · Einstieg jederzeit möglich. Schnupperstunde unverbindlich, aktuelle Termine und Anmeldung im Kursplan.':
    'Adults, all levels · join at any time. The trial class comes with no commitment. Current dates and registration in the class schedule.',
  'Powerstyling mit Capoeira-Elementen ist ein intensives und spielerisches Ganzkörpertraining: Balance, Kraft, Koordination und Soft-Akrobatik Skills werden in „Animal Flow"-artigen Sequenzen zu grooviger Musik trainiert und neue Bewegungsmöglichkeiten exploriert. Zum Schluss wird das Gelernte im typischen Capoeira-Spielflow umgesetzt. Ein schweißtreibender Spaß für alle.':
    'Powerstyling with elements of capoeira is an intense and playful full-body workout: you train balance, strength, coordination and soft acrobatics skills in sequences similar to “Animal Flow”, set to groovy music, and explore new ways of moving. At the end, you put what you have learned into practice in the typical flow of a capoeira game. Sweaty fun for everyone.',
  'Balance, Kraft & Koordination': 'Balance, strength & coordination',
  'Soft-Akrobatik Skills': 'Soft acrobatics skills',
  '„Animal Flow"-artige Sequenzen zu grooviger Musik': 'Sequences similar to “Animal Flow”, set to groovy music',
  'Capoeira-Spielflow am Ende der Stunde': 'Capoeira game flow at the end of the class',
  'Frau im einarmigen Handstand vor einer Graffitiwand': 'Woman in a one-armed handstand in front of a graffiti wall',
  'Zwei Personen im Capoeira-Spiel vor hellem Himmel': 'Two people playing capoeira against a bright sky',
  'Zwei Personen beim Rad am Strand in der Abendsonne': 'Two people doing cartwheels on the beach in the evening sun',

  // Artistik für Kinder
  'Artistik für Kinder': 'Circus Skills for Kids',
  '5 bis 12 Jahre · mit Michael': 'Ages 5 to 12 · with Michael',
  'Für Kinder von 5 bis 12': 'For children aged 5 to 12',
  'Kinder 5 bis 12 Jahre': 'Children aged 5 to 12',
  'Spielerische Akrobatik für Kinder mit Michael. Luftakrobatik, Tellerdrehen, Jonglieren und alles, worauf die Kids gerade Lust haben. Eine Stunde voller Bewegung, Kreativität und Spaß.':
    'Playful acrobatics for children with Michael. Aerial acrobatics, plate spinning, juggling and whatever else the kids are in the mood for. An hour full of movement, creativity and fun.',
  'Luftakrobatik (kindgerecht)': 'Aerial acrobatics (suitable for children)',
  Tellerdrehen: 'Plate spinning',
  Jonglieren: 'Juggling',
  'Spielerische Bodenakrobatik': 'Playful floor acrobatics',
  'Freie Wahl je nach Lust der Gruppe': 'Free choice, depending on what the group feels like',
  'Michael im roten Kostüm reicht einem Kind die Hand': 'Michael in a red costume holding out his hand to a child',
  'Michael im roten Kostüm neben einem Koffer': 'Michael in a red costume next to a suitcase',
  'Michael als Walking Act unter Publikum': 'Michael performing as a walking act among the audience',

  // Urban Acrobatics
  'Breaking meets Akrobatik · Jugendliche & Erwachsene': 'Breaking meets acrobatics · teens & adults',
  'Für Jugendliche und Erwachsene': 'For teens and adults',
  'Jugendliche und Erwachsene, Anfänger bis Fortgeschrittene': 'Teens and adults, beginner to advanced',
  'Ein dynamischer Kurs an der Schnittstelle von Breaking und Akrobatik, mit Fokus auf Körperkontrolle, Kraft und fließende Bewegungsabläufe. Breaking-Elemente werden neu interpretiert und in einen rein akrobatischen Kontext übertragen.':
    'A dynamic class where breaking and acrobatics meet, with a focus on body control, strength and flowing movement. Elements of breaking are reinterpreted and carried over into a purely acrobatic context.',
  Kraft: 'Strength',
  Dynamik: 'Dynamics',
  Körperkontrolle: 'Body control',
  'Breaker im Freeze auf dem Kopf vor Publikum': 'Breaker in a head freeze in front of an audience',
  'Breaking-Battle in einer vollen Halle': 'Breaking battle in a packed hall',
  'Breaker im Kopfstand, Schwarzweißaufnahme': 'Breaker in a headstand, black and white photo',

  // Cyr Wheel
  'Jugendliche & Erwachsene · an showfreien Freitagen': 'Teens & adults · on Fridays without a show',
  'Jugendliche & Erwachsene · Einsteiger:innen willkommen': 'Teens & adults · beginners welcome',
  'Das Cyr Wheel gehört zu den spektakulärsten Disziplinen des zeitgenössischen Zirkus. In diesem Kurs lernst du Grundtechniken wie Wave, Pirouette und Coin, baust Körpergefühl auf und entwickelst eigene Bewegungsabläufe im Rad. Findet an Freitagen ohne Show statt, aktuelle Termine immer auf der Startseite.':
    'The Cyr wheel is one of the most spectacular disciplines in contemporary circus. In this class you learn basic techniques such as wave, pirouette and coin, build body awareness and develop your own movement sequences in the wheel. Takes place on Fridays without a show. You will always find the current dates on the home page.',
  'Cyr Wheel Grundtechniken (Wave, Pirouette, Coin)': 'Basic Cyr wheel techniques (wave, pirouette, coin)',
  'Körperspannung & Balance im Rad': 'Body tension & balance in the wheel',
  'Kraft- und Konditionsaufbau': 'Building strength and stamina',
  'Erste Sequenzen und Übergänge': 'First sequences and transitions',
  'Artist im Cyr Wheel in Bewegung': 'Artist moving in the Cyr wheel',
  'Cyr Wheel im Dome': 'Cyr wheel in the dome',
  'Chris mit dem Cyr Wheel': 'Chris with the Cyr wheel',

  // Preise
  Einzelstunde: 'Single class',
  'Einzelstunde Capoeira': 'Single class, Capoeira',
  Schnupperstunde: 'Trial class',
  'Probestunde Capoeira': 'Trial class, Capoeira',
  'Workshop-Tag': 'Workshop day',
  Zehnerkarte: 'Pass for ten classes',
  Fünferkarte: 'Pass for five classes',
  'Fünferkarte Capoeira': 'Pass for five classes, Capoeira',
  'Monatsabo Capoeira': 'Monthly membership, Capoeira',
  'Monatsabo Kinderzirkus': 'Monthly membership, children’s circus',

  // Workshop Salto & Flick-Flack
  'Salto & Flick-Flack': 'Flips & Back Handsprings',
  '10 bis 60 Jahre': 'Ages 10 to 60',
  'Ein Tag Bodenakrobatik mit vielen Vorübungen für Salto und Flick-Flack, auf Matten und mit Hilfestellung. Jeder Tag wird einzeln gebucht. Wer beide Tage mitmacht, hat am meisten davon.':
    'A day of floor acrobatics with plenty of progressions for flips and the back handspring, on mats and with spotting. Each day is booked separately. You get the most out of it if you join both.',
  'Alle ab 10 Jahren. Etwas Erfahrung ist willkommen, zum Beispiel ein sicheres Rad, Handstand und Rolle.':
    'Everyone aged 10 and up. Some experience is welcome, for example a solid cartwheel, handstand and roll.',
  'Tag 1. Bei Minderjährigen brauchen wir eine Einverständniserklärung der Eltern.':
    'Day 1. For minors we need a declaration of consent from their parents.',
  'Tag 2. Für den Intensivteil mit Jakob ab 15 Uhr brauchst du sichere Grundtechnik. Bei Minderjährigen brauchen wir eine Einverständniserklärung der Eltern.':
    'Day 2. For the intensive session with Jakob from 15:00 you need solid basic technique. For minors we need a declaration of consent from their parents.',

  // Notizen im Wochenplan
  'Tricking & Breaking in Planung, Termine folgen.': 'Tricking & breaking are being planned, dates to follow.',
  'Aktuell keine Kurse, neue Termine folgen.': 'No classes at the moment, new dates to follow.',
  'In Planung, Workshops folgen': 'In planning, workshops to follow',
}

/** Kurstext in der gewünschten Sprache. Ohne Übersetzung bleibt er deutsch. */
export function kursText<T extends string | null>(text: T, lang: 'de' | 'en'): T | string {
  if (lang === 'de' || !text) return text
  return EN[text.trim()] ?? text
}

function kursInSprache(kurs: Kurs): Kurs {
  return {
    ...kurs,
    title: kursText(kurs.title, 'en'),
    sub: kursText(kurs.sub, 'en'),
    description: kursText(kurs.description, 'en'),
    inhalte: kurs.inhalte.map((punkt) => kursText(punkt, 'en')),
    alter: kursText(kurs.alter, 'en'),
    fuerWen: kursText(kurs.fuerWen, 'en'),
    bookingLabel: kursText(kurs.bookingLabel, 'en'),
    bookingNote: kursText(kurs.bookingNote, 'en'),
    bilder: kurs.bilder.map((bild) => ({ ...bild, alt: kursText(bild.alt, 'en') })),
  }
}

/** Ganzes Kursprogramm in der gewünschten Sprache. */
export function programmInSprache(programm: Kursprogramm, lang: 'de' | 'en'): Kursprogramm {
  if (lang === 'de') return programm
  return {
    kurse: programm.kurse.map(kursInSprache),
    woche: programm.woche.map((tag) => ({
      ...tag,
      note: kursText(tag.note, 'en'),
      eintraege: tag.eintraege.map((eintrag) => ({ ...eintrag, kurs: kursInSprache(eintrag.kurs) })),
    })),
  }
}
