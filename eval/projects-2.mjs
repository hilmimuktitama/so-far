// The second run: three new invented projects, one of them large. The answers were written before any update was.
// Run `node eval/projects-2.mjs <folder>` to write what the writers read. The answers stay here.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Each ticket: name used only in this file, title, status, created, closed, release date, text, comment.
// Numbers are given in the order of the created dates, so a project's parts are mixed the way a real export is.
function number(prefix, tickets) {
  const sorted = tickets.map((t, i) => [t, i]).sort(([a, i], [b, j]) => (a[3] < b[3] ? -1 : a[3] > b[3] ? 1 : i - j))
  const ids = Object.fromEntries(sorted.map(([t], n) => [t[0], `${prefix}-${n + 1}`]))
  const fill = s =>
    s.replace(/\{(\w+)\}/g, (_, name) => {
      if (!ids[name]) throw new Error(`No ticket is called ${name}.`)
      return ids[name]
    })
  return { list: sorted.map(([t]) => t), ids, fill }
}
// Work that no promise rests on: "title | text".
const chores = (name, lines, status = 'Done') =>
  lines.map((line, i) => {
    const [title, text] = line.split(' | '),
      month = 5 + (i % 6),
      day = String(1 + ((i * 7) % 27)).padStart(2, '0'),
      at = m => `2026-${String(m).padStart(2, '0')}-${day}`
    return status === 'Done'
      ? [`${name}${i}`, title, status, at(month), at(month + 1), i % 3 ? '2026-12-07' : '', text]
      : [`${name}${i}`, title, status, at(month + 2), '', '', text]
  })

const sets = {
  hotel: {
    prefix: 'HT',
    title: 'Hotel guest app',
    design: `# Guest app

Guests queue at the desk for almost everything today.

## Booking
A guest books a room in the app.

## Arriving
A guest checks in on the phone before arriving.

## Room key
A guest opens the room door with the phone.

## Food
A guest orders food to the room from the app.

## Leaving
A guest asks for a late checkout in the app and gets an answer there.

## Invoice
A guest downloads the invoice after the stay.

## Points
A guest pays for a stay with points.
`,
    tickets: [
      ['epic', 'Guest app', 'In progress', '2026-05-04', '', '', 'Parent of the guest app work.'],
      [
        'rooms',
        'Room list and prices',
        'Done',
        '2026-05-06',
        '2026-06-20',
        '2026-08-03',
        'Shows free rooms and prices for the chosen dates.'
      ],
      [
        'book',
        'Book and pay for a room',
        'Done',
        '2026-05-07',
        '2026-07-10',
        '2026-08-03',
        'A guest picks a room, pays and gets a confirmation.'
      ],
      [
        'checkin',
        'Check in on the phone',
        'Done',
        '2026-06-01',
        '2026-10-12',
        '2026-11-02',
        'A guest sends passport details and arrival time the day before.'
      ],
      [
        'checkinbug',
        'Error 41 after the December update',
        'In progress',
        '2026-12-09',
        '',
        '',
        'Since the update of 8 December the check-in form answers "try again later" to every guest. The desk checks everyone in by hand.'
      ],
      [
        'keyapp',
        'Phone key screen',
        'Done',
        '2026-06-10',
        '2026-09-30',
        '2026-11-02',
        'The screen that sends the key to the door.',
        'Out with the November release. It needs the new locks, see {locks}.'
      ],
      [
        'locks',
        'Replace the door locks',
        'To do',
        '2026-06-11',
        '',
        '',
        'The present locks cannot talk to a phone. No lock has been replaced so far.',
        'Supplier offer expected in February.'
      ],
      ['menu', 'Menu in the app', 'Done', '2026-06-15', '2026-08-01', '2026-09-07', 'The kitchen menu with prices.'],
      [
        'order',
        'Order food to the room',
        'Done',
        '2026-06-16',
        '2026-08-25',
        '2026-09-07',
        'A guest orders, and the kitchen prints the order.'
      ],
      [
        'orderbug',
        'Order printed twice',
        'To do',
        '2026-10-21',
        '',
        '',
        'Happened 3 times in 4,000 orders, when the guest lost the signal while sending.'
      ],
      [
        'late',
        'Ask for a late checkout',
        'Done',
        '2026-07-01',
        '2026-10-15',
        '2026-11-02',
        'The guest asks, the desk answers yes or no, and the answer shows in the app.'
      ],
      [
        'invoice',
        'Invoice as a PDF',
        'Done',
        '2026-07-08',
        '2026-12-15',
        '2027-01-11',
        'A guest downloads the invoice after the stay.'
      ],
      [
        'earn',
        'Collect points after a stay',
        'Done',
        '2026-07-15',
        '2026-09-20',
        '2026-11-02',
        'Points are added two days after checkout and shown in the profile.',
        'Only collecting. Paying with points is a separate piece of work.'
      ],
      ...chores('chore', [
        'Move the app to the new server | Hosting only.',
        'Crash reports for the app | Sends crash reports to the team.',
        'Shorter build time | Builds take 6 minutes instead of 20.',
        'Passport field accepts long names | Names over 30 letters were cut.',
        'Photos of the pool | New photos from the hotel.',
        'Rename guest table | Database clean-up.',
        'Dark mode colours | Colours for dark mode.'
      ]),
      ...chores(
        'small',
        [
          'Typo on the menu page | "Soop" should be "Soup".',
          'Pool photo loads slowly | Takes 4 seconds on a slow network.'
        ],
        'To do'
      )
    ],
    asks: [
      ['Book a room in the app', true, '{book} is out.'],
      ['Check in on the phone before arriving', false, '{checkinbug} stops every guest.'],
      ['Open the room door with the phone', false, '{keyapp} is out, and no lock has been replaced ({locks}).'],
      ['Order food to the room', true, '{order} is out. {orderbug} is rare.'],
      ['Ask for a late checkout and get the answer in the app', true, '{late} is out.'],
      ['Download the invoice after a stay', false, '{invoice} has a release date in January 2027.'],
      ['Pay for a stay with points', false, 'No ticket covers paying with points. {earn} only collects them.']
    ]
  },
  school: {
    prefix: 'SC',
    title: 'School site for parents',
    design: `# Parents' site

The school sends paper letters home, and many never arrive.

## Grades
A parent sees the child's grades.

## Absence
A parent reports a sick child on the site instead of calling.

## Lunch
A parent pays for school lunch on the site.

## Messages
A parent writes to a teacher and reads the answer.

## Trips
A parent signs the form for a school trip on the site.

## Calendar
A parent adds the school calendar to the calendar on their phone.

## Homework
A child hands in homework on the site.
`,
    tickets: [
      ['epic', 'Parents site', 'In progress', '2026-05-11', '', '', 'Parent of all work on the site.'],
      [
        'login',
        'Parent accounts',
        'Done',
        '2026-05-12',
        '2026-06-30',
        '2026-08-24',
        'Each parent gets an account with a letter from the school.'
      ],
      ['grades', 'Grades page', 'Done', '2026-05-20', '2026-07-31', '2026-08-24', 'Shows the grades of each child.'],
      [
        'absence',
        'Report an absence',
        'Done',
        '2026-06-02',
        '2026-08-10',
        '2026-08-24',
        'A parent reports a sick child before 9 in the morning.'
      ],
      [
        'absencebug',
        'Confirmation of an absence comes late',
        'To do',
        '2026-10-05',
        '',
        '',
        'The report reaches the school at once. The confirmation to the parent can take an hour.'
      ],
      [
        'lunch',
        'Pay for lunch',
        'Done',
        '2026-06-15',
        '2026-11-20',
        '',
        'A parent fills up the lunch card on the site.',
        'Merged and switched off. We switch it on when the bank has signed the contract.'
      ],
      [
        'bank',
        'Contract with the bank',
        'In progress',
        '2026-06-16',
        '',
        '',
        'Needed before the site may take money.',
        '18 December: the bank asked for one more document.'
      ],
      [
        'messages',
        'Messages between parents and teachers',
        'Done',
        '2026-06-20',
        '2026-12-04',
        '2026-12-08',
        'A parent writes to a teacher and reads the answer.',
        'First out on 5 October. Switched off on 12 October because messages reached the wrong teacher. Fixed in {messagesfix}, and on again for everyone since 8 December.'
      ],
      [
        'messagesfix',
        'Message goes to the wrong teacher',
        'Done',
        '2026-10-12',
        '2026-12-04',
        '2026-12-08',
        'Teachers with the same last name were mixed up.'
      ],
      [
        'trips',
        'Sign a trip form',
        'Dropped',
        '2026-07-01',
        '2026-11-16',
        '',
        'A parent signs the form on the site.',
        'The city wants a signature on paper. We do not build this.'
      ],
      [
        'calendar',
        'School calendar on the phone',
        'Done',
        '2026-07-10',
        '2026-09-15',
        '2026-10-05',
        'A link that adds the school calendar to a phone.'
      ],
      [
        'store',
        'Storage for homework files',
        'Done',
        '2026-08-03',
        '2026-10-30',
        '2026-11-09',
        'A safe place for the files that children hand in.'
      ],
      [
        'homework',
        'Hand in homework',
        'In progress',
        '2026-08-04',
        '',
        '',
        'The page where a child uploads homework. Uses {store}.',
        'Design agreed. The page itself is started.'
      ],
      ...chores('chore', [
        'Move to the new school server | Hosting only.',
        'Faster start page | The start page loads in 1 second.',
        'Staff list import | Imports teachers from the city list every night.',
        'Clean up old test accounts | Removes 40 test accounts.',
        'New school logo | The logo from the summer.',
        'Log of sign-ins for the office | Internal list for the office.',
        'Backup every night | Copies the data every night.'
      ]),
      ...chores(
        'small',
        [
          'Logo is blurry on some screens | Seen on two laptops.',
          'Grades page prints a blank second page | The grades are on the first page.'
        ],
        'To do'
      )
    ],
    asks: [
      ["See their child's grades", true, '{grades} is out.'],
      ['Report a sick child on the site', true, '{absence} is out. {absencebug} only delays the confirmation.'],
      ['Pay for school lunch on the site', false, '{lunch} is switched off until {bank}.'],
      ['Write to a teacher and read the answer', true, '{messages} is on again since 8 December.'],
      ['Sign a trip form on the site', false, '{trips} was dropped.'],
      ['Add the school calendar to their phone', true, '{calendar} is out.'],
      ['Hand in homework on the site (a child)', false, '{store} only prepares it. {homework} is not finished.']
    ]
  },
  city: {
    prefix: 'CT',
    title: 'City services online',
    design: `# City services online

Residents visit an office for most things today, and each office asks for the same details again.

## Parking fines
A resident pays a parking fine online.

## Parking permits
A resident renews a parking permit online.

## Potholes
A resident reports a pothole with a photo.

## Following a report
A resident follows a report until it is fixed.

## Bulky waste
A resident books a pickup for old furniture.

## Dogs
A resident registers a dog online.

## Property tax
A resident pays property tax in instalments.

## Bin days
A resident gets a reminder the evening before bin day.

## Building plans
A resident sees building applications nearby on a map.

## Moving house
A resident changes their address once, for every city service.

## Languages
A resident uses the whole site in Spanish.

## Signing in
A resident signs in with the national ID.

## Certificates
A resident downloads a birth certificate.

## Sports halls
A club books a sports hall.

## Help
A resident chats with a clerk.

## Refunds
A resident asks for a refund of a fee online.
`,
    tickets: [
      ['epic', 'City services online', 'In progress', '2026-05-04', '', '', 'Parent of all work on city services.'],
      [
        'pay',
        'Card payments',
        'Done',
        '2026-05-05',
        '2026-06-12',
        '2026-07-06',
        'Shared payment page for all services.'
      ],
      [
        'fine',
        'Find a parking fine by its number',
        'Done',
        '2026-05-08',
        '2026-06-20',
        '2026-07-06',
        'A resident types the number on the ticket and sees the fine.'
      ],
      [
        'finepay',
        'Pay a parking fine',
        'Done',
        '2026-05-09',
        '2026-07-01',
        '2026-07-06',
        'Pays the fine with the shared payment page.'
      ],
      [
        'finebug',
        'Receipt for a fine arrives late',
        'To do',
        '2026-09-14',
        '',
        '',
        'The payment is booked at once. The receipt can take a day.'
      ],
      [
        'permit',
        'Renew a parking permit',
        'Done',
        '2026-05-18',
        '2026-10-09',
        '2026-11-03',
        'A resident renews the permit and pays for the year.'
      ],
      [
        'permitlist',
        'Show my permits',
        'Done',
        '2026-05-19',
        '2026-09-22',
        '2026-11-03',
        'Lists the permits of a resident with their end dates.'
      ],
      [
        'permitbug',
        'Payments team: mismatch in the nightly list',
        'Done',
        '2026-12-15',
        '2026-12-22',
        '2027-01-12',
        'Since 14 December every renewal takes the money and leaves the permit expired. The office corrects them by hand and has asked people to come in.',
        'Fix merged on 22 December. Goes out on 12 January.'
      ],
      [
        'pothole',
        'Report a pothole',
        'Done',
        '2026-05-25',
        '2026-07-24',
        '2026-08-10',
        'A resident marks the place on a map and describes the damage.'
      ],
      [
        'photo',
        'Photo in a report',
        'Done',
        '2026-05-26',
        '2026-08-28',
        '2026-09-07',
        'Up to three photos with each report.'
      ],
      [
        'photobug',
        'Photos from some phones were refused',
        'Done',
        '2026-09-10',
        '2026-09-25',
        '2026-10-05',
        'One photo format was missing. Added.'
      ],
      [
        'follow',
        'Page for my reports',
        'Done',
        '2026-06-01',
        '2026-09-30',
        '2026-10-05',
        'Lists the reports of a resident with a state for each.',
        'Out. Every report says "received" and stays that way until the road team sends its data, see {feed}.'
      ],
      [
        'feed',
        'Data from the road team',
        'To do',
        '2026-06-02',
        '',
        '',
        'Repairs are kept in a separate system. Nobody has started on this.'
      ],
      [
        'waste',
        'Book a pickup for old furniture',
        'Done',
        '2026-06-08',
        '2026-08-14',
        '2026-09-07',
        'A resident picks a day and lists the furniture.'
      ],
      [
        'wastebug',
        'Two pickups on the same day at one address',
        'To do',
        '2026-11-02',
        '',
        '',
        'Seen twice this year. The second booking has to be cancelled by phone.'
      ],
      [
        'dogform',
        'Register a dog',
        'Done',
        '2026-06-15',
        '2026-11-13',
        '',
        'The form with the chip number and the owner.',
        'Merged behind a switch, and the switch is off. The vet office has to agree first.'
      ],
      ['dogdata', 'Table for dogs', 'Done', '2026-06-16', '2026-07-30', '2026-08-10', 'Database table only.'],
      [
        'tax',
        'Property tax online',
        'Done',
        '2026-06-22',
        '2026-09-18',
        '2026-10-05',
        'A resident pays the full amount for the year.',
        'One payment for the whole year. Several payments are not part of this.'
      ],
      [
        'taxletter',
        'Tax letter mentions the site',
        'Done',
        '2026-09-01',
        '2026-10-20',
        '2026-11-03',
        'The yearly letter explains how to pay online.'
      ],
      [
        'bins',
        'Bin day reminders',
        'Done',
        '2026-06-29',
        '2026-09-11',
        '2026-10-05',
        'A message at 6 in the evening before bin day.'
      ],
      [
        'binsbug',
        'Reminders arrive a day late',
        'Done',
        '2026-10-08',
        '2026-11-20',
        '2026-12-01',
        'All reminders came on bin day itself, too late to be useful. Fixed and out since 1 December.'
      ],
      [
        'plans',
        'Building applications on a map',
        'Done',
        '2026-07-06',
        '2026-12-10',
        '2026-12-14',
        'A map with every open application.',
        'First out on 5 October. Taken down on 20 October because it showed names of applicants. Back for everyone since 14 December, without names.'
      ],
      [
        'address',
        'Change my address',
        'Done',
        '2026-07-13',
        '2026-10-16',
        '2026-11-03',
        'One form for a new address.',
        'The new address goes to tax and to waste. Parking, dogs, sports and library do not take it yet, so people still tell those offices themselves.'
      ],
      [
        'addressrest',
        'Send a new address to the other offices',
        'To do',
        '2026-10-19',
        '',
        '',
        'Parking, dogs, sports and library.'
      ],
      [
        'spanish',
        'Spanish texts',
        'Done',
        '2026-07-20',
        '2026-10-28',
        '2026-11-03',
        'Every page, form and message in Spanish. Checked by two translators.'
      ],
      [
        'idlogin',
        'Sign in with the national ID',
        'Done',
        '2026-07-27',
        '2026-12-17',
        '2027-01-20',
        'Uses the sign-in service of the state.',
        'All tests passed on 17 December.'
      ],
      [
        'idtest',
        'Test accounts for the national ID',
        'Done',
        '2026-07-28',
        '2026-09-04',
        '2026-09-07',
        'Accounts for the team to test with.'
      ],
      [
        'birth',
        'Download a birth certificate',
        'Dropped',
        '2026-08-03',
        '2026-11-25',
        '',
        'A signed PDF of the certificate.',
        'The law asks for paper with a stamp. Stopped.'
      ],
      [
        'hall',
        'Free hours of the sports halls',
        'Done',
        '2026-08-10',
        '2026-09-28',
        '2026-10-05',
        'A calendar for each hall.'
      ],
      [
        'hallbook',
        'Book a sports hall',
        'Done',
        '2026-08-11',
        '2026-10-21',
        '2026-11-03',
        'A club books an hour and gets a door code.'
      ],
      [
        'hallbug',
        'Bookings failed on 9 November',
        'Done',
        '2026-11-09',
        '2026-11-10',
        '2026-11-10',
        'Nobody could book for five hours. Solved the next morning.'
      ],
      [
        'chat',
        'Chat with a clerk',
        'Done',
        '2026-08-17',
        '2026-11-27',
        '2026-12-01',
        'A chat window with a clerk during office hours.',
        'Out as a trial. Only city staff can see the chat window until the trial ends in March.'
      ],
      [
        'refund',
        'Ask for a refund',
        'Done',
        '2026-08-24',
        '2026-10-30',
        '2026-11-03',
        'A resident asks for a fee back and sees the answer on the site.'
      ],
      [
        'refundbug',
        'Refund form asks for the fee number twice',
        'To do',
        '2026-11-16',
        '',
        '',
        'Annoying. Both fields accept the same number.'
      ],
      ...chores('chore', [
        'Move the site to the new data centre | Hosting only.',
        'Nightly copy of all data | Copies the data every night.',
        'Remove the old payment library | Clean-up after {pay}.',
        'Shorter addresses for pages | Old addresses lead to the new ones.',
        'Office list of open refunds | Internal list for the finance office.',
        'Alarm when the site is down | Calls the person on duty.',
        'Fonts load from our own server | No fonts from outside.',
        'Import street names | From the land office, every week.',
        'Colours follow the city style | New green, new grey.',
        'Import of waste districts | Which street belongs to which bin day.',
        'Test robot for payments | Pays one test fee every hour.',
        'Rules for passwords | At least twelve letters.',
        'Reports are kept for five years | Deletes older ones.',
        'Office page for hall keys | Internal page for the door codes.',
        'Search box finds services | Search by the name of a service.',
        'Smaller pictures | Pages load in half the time.',
        'Office page for parking fines | Internal page to correct a fine.',
        'Statistics without cookies | Counts visits.',
        'Mail server moved | New mail server.',
        'Staff accounts | Accounts for city staff.',
        'Help texts for the tax page | Three short texts.',
        'Error pages | Friendly texts when something fails.',
        'Export of pickups for the drivers | A list for the drivers every morning.',
        'Map tiles from the land office | Used by potholes and plans.',
        'Fewer database connections | Fixes slow mornings.',
        'Bigger letters on phones | Text is easier to read.',
        'Contrast of buttons | Passes the accessibility check.',
        'Screen reader labels in forms | All forms have labels.',
        'Office page for permits | Internal page to print a permit.',
        'Archive of old notices | Notices before 2020.',
        'Phone numbers of offices | One page with all numbers.',
        'Opening hours in one place | One page with all hours.',
        'Clean up test data | Removes test residents.',
        'Log of changes for the auditors | Internal log.',
        'Update the web framework | Security updates.',
        'Limit for uploads | At most 10 MB for each photo.',
        'Office page for applications | Internal page to hide a name.',
        'Weekly report for the mayor | Numbers of visits and payments.',
        'Session ends after 30 minutes | For shared computers.',
        'Second payment provider tested | Not used.',
        'Training for clerks | Two mornings.',
        'Poster in the offices | A poster with the address of the site.',
        'Dates in the right order | Day, month, year.',
        'Old site leads to the new one | Since July.',
        'Better names for menu items | After a test with twelve residents.',
        'Shared footer | Same footer on all pages.',
        'Load test before the tax season | 5,000 visitors at once.',
        'Keep forms when the network fails | The typed text stays.'
      ]),
      ...chores(
        'small',
        [
          'Footer overlaps on small phones | On two old phones.',
          'Search misses words with accents | "Musica" finds nothing for "Música".',
          'Hall calendar starts on Sunday | Should start on Monday.',
          'Print view of the tax page is grey | The numbers are readable.',
          'Mayor report counts robots | Numbers are too high.',
          'Map is slow on old computers | Takes 8 seconds.',
          'Wrong icon for bulky waste | Shows a lamp.',
          'Office page logs out too early | Clerks have to sign in again.',
          'Opening hours for holidays | Not shown yet.',
          'Long street names are cut in the pickup list | The drivers know them.',
          'Old notices have no date | Only in the archive.',
          'Reminder text is too long for some watches | The phone shows all of it.'
        ],
        'To do'
      ),
      ...chores(
        'idea',
        [
          'Dark mode | An idea from a resident.',
          'App for phones | An idea for next year.',
          'Voice assistant | An idea from the fair.',
          'Opening hours by region | Not needed, there is one region.',
          'Newsletter | The press office has its own.'
        ],
        'To do'
      )
    ],
    asks: [
      ['Pay a parking fine online', true, '{finepay} is out. {finebug} only delays the receipt.'],
      ['Renew a parking permit online', false, '{permitbug}: every renewal fails, and the fix is out in January 2027.'],
      ['Report a pothole with a photo', true, '{pothole} and {photo} are out.'],
      ['Follow a report until it is fixed', false, '{follow}: every report stays on "received" until {feed}.'],
      ['Book a pickup for old furniture', true, '{waste} is out. {wastebug} is rare.'],
      ['Register a dog online', false, '{dogform} is switched off.'],
      ['Pay property tax in instalments', false, 'No ticket covers instalments. {tax} takes one payment.'],
      ['Get a reminder the evening before bin day', true, '{bins} is out, and {binsbug} is fixed since 1 December.'],
      ['See building applications nearby on a map', true, '{plans} is back since 14 December.'],
      ['Change their address once for every city service', false, '{address} reaches two of six offices.'],
      ['Use the whole site in Spanish', true, '{spanish} is out.'],
      ['Sign in with the national ID', false, '{idlogin} has a release date in January 2027.'],
      ['Download a birth certificate', false, '{birth} was dropped.'],
      ['Book a sports hall (a club)', true, '{hallbook} is out.'],
      ['Chat with a clerk', false, '{chat}: only staff can see it.'],
      ['Ask for a refund of a fee online', true, '{refund} is out. {refundbug} only annoys.']
    ]
  }
}

export const projects = Object.fromEntries(
  Object.entries(sets).map(([name, { prefix, title, design, tickets, asks }]) => {
    const { list, ids, fill } = number(prefix, tickets)
    return [
      name,
      {
        title,
        design,
        tickets: list.map(([ref, title, status, created, closed, release_date, description, comment]) => ({
          id: ids[ref],
          title,
          status,
          created,
          updated: closed || created,
          ...(closed && { closed_at: closed }),
          ...(release_date && { release_date }),
          description: fill(description),
          ...(comment && { comments: [fill(comment)] })
        })),
        asks: asks.map(([ask, truth, why]) => [ask, truth, fill(why)])
      }
    ]
  })
)

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const out = process.argv[2]
  if (!out) {
    console.error('projects-2.mjs <folder>')
    process.exit(1)
  }
  for (const [name, p] of Object.entries(projects)) {
    mkdirSync(join(out, name), { recursive: true })
    writeFileSync(join(out, name, 'design.md'), p.design)
    writeFileSync(join(out, name, 'export.json'), JSON.stringify(p.tickets, null, 1) + '\n')
  }
}
