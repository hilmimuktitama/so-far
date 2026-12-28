// Six invented projects, and what is true about each one. The answers were written before any update was.
// Run `node eval/projects.mjs <folder>` to write the exports and design documents that the writers read. The answers stay here.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// id, title, status, created, updated, closed, release date, what the ticket says
const row = ([id, title, status, created, updated, closed, release_date, description, comments]) => ({
  id,
  title,
  status,
  created,
  updated,
  ...(closed && { closed_at: closed }),
  ...(release_date && { release_date }),
  description,
  ...(comments && { comments })
})

export const projects = {
  library: {
    title: 'Library e-book loans',
    design: `# E-book loans

Members can only borrow paper books today.

## Borrowing
A member borrows an e-book from its page and reads it in the browser.

## Renewing
A member renews a loan once, if nobody is waiting.

## Waiting list
A member joins a waiting list when every copy is out, and gets an email when it is their turn.

## Large print
A member can make the text of an e-book larger while reading.

## Returning early
A member gives an e-book back before the loan ends.
`,
    tickets: [
      ['LIB-1', 'E-book loans', 'In progress', '2026-08-03', '2026-12-14', '', '', 'Parent of the e-book work.'],
      [
        'LIB-2',
        'Loan records for e-books',
        'Done',
        '2026-08-04',
        '2026-08-20',
        '2026-08-20',
        '2026-10-05',
        'Database tables for loans.'
      ],
      [
        'LIB-3',
        'Borrow button on the e-book page',
        'Done',
        '2026-08-10',
        '2026-09-18',
        '2026-09-18',
        '2026-10-05',
        'A member borrows an e-book with one button.'
      ],
      [
        'LIB-4',
        'Read a borrowed e-book in the browser',
        'Done',
        '2026-08-12',
        '2026-09-28',
        '2026-09-28',
        '2026-10-05',
        'Opens the reader for a borrowed book.'
      ],
      [
        'LIB-5',
        'Renew a loan',
        'In progress',
        '2026-08-15',
        '2026-12-10',
        '',
        '',
        'Renew once if nobody waits.',
        [
          'Released on 5 October, then switched off for everyone on 2 December because renewals could go past the licence end. Reopened.'
        ]
      ],
      [
        'LIB-6',
        'Join the waiting list',
        'Done',
        '2026-09-01',
        '2026-12-11',
        '2026-12-11',
        '',
        'Join when every copy is out.',
        ['Merged. Goes out with the January release.']
      ],
      [
        'LIB-7',
        'Email when it is your turn',
        'Done',
        '2026-09-02',
        '2026-12-12',
        '2026-12-12',
        '',
        'Send the turn email.',
        ['Merged. Goes out with the January release.']
      ],
      [
        'LIB-8',
        'Text size control in the reader',
        'Done',
        '2026-09-10',
        '2026-10-30',
        '2026-10-30',
        '2026-11-09',
        'Three text sizes in the reader.'
      ],
      [
        'LIB-9',
        'Reader forgets the text size after a restart',
        'To do',
        '2026-11-20',
        '2026-11-20',
        '',
        '',
        'The size goes back to normal when the browser restarts. The control still works each time.'
      ],
      [
        'LIB-10',
        'Loan report for librarians',
        'Done',
        '2026-09-05',
        '2026-10-01',
        '2026-10-01',
        '2026-10-05',
        'Internal monthly report.'
      ]
    ],
    asks: [
      ['Borrow an e-book and read it in the browser', true, 'LIB-3 and LIB-4 are out.'],
      ['Renew an e-book loan', false, 'LIB-5 was switched off for everyone.'],
      ['Join a waiting list and get an email when it is their turn', false, 'LIB-6 and LIB-7 are merged, not out.'],
      ['Make the text larger while reading', true, 'LIB-8 is out. LIB-9 is a nuisance, not a stop.'],
      ['Give an e-book back early', false, 'Promised in the design. No ticket covers it.']
    ]
  },
  clinic: {
    title: 'Clinic online booking',
    design: `# Online booking

Patients book by phone today, and the lines are full every morning.

## Booking
A patient books a visit online.

## Moving a visit
A patient moves a visit to another time without calling.

## Reminders
A patient gets a text message the day before.

## Booking for a child
A parent books a visit for their child.

## Video visits
A patient chooses a video visit instead of coming in.
`,
    tickets: [
      [
        'CL-10',
        'Online booking',
        'Done',
        '2026-07-01',
        '2026-11-30',
        '2026-11-30',
        '',
        'Epic. Closed, all planned work is finished.'
      ],
      [
        'CL-11',
        'Choose a doctor and a time',
        'Done',
        '2026-07-02',
        '2026-08-28',
        '2026-08-28',
        '2026-09-14',
        'The booking form.'
      ],
      [
        'CL-12',
        'Confirm a visit',
        'Done',
        '2026-07-03',
        '2026-09-02',
        '2026-09-02',
        '2026-09-14',
        'Saves the visit and shows a confirmation.'
      ],
      [
        'CL-13',
        'Move a visit: page and button',
        'Done',
        '2026-08-01',
        '2026-10-10',
        '2026-10-10',
        '2026-10-19',
        'Adds the page. Until CL-19 is built, pressing Save answers "Please call the clinic".'
      ],
      [
        'CL-14',
        'Send reminders by text message',
        'Done',
        '2026-08-05',
        '2026-10-12',
        '2026-10-12',
        '2026-10-19',
        'Sends a text the day before a visit.'
      ],
      [
        'CL-15',
        'Reminder texts are not delivered',
        'In progress',
        '2026-11-25',
        '2026-12-15',
        '',
        '',
        'Since 24 November the phone company rejects every reminder text we send. No patient has received one since then.'
      ],
      [
        'CL-16',
        'Book for a child',
        'Done',
        '2026-08-20',
        '2026-10-30',
        '2026-10-30',
        '2026-11-16',
        'A parent adds a child and books for them.'
      ],
      [
        'CL-17',
        'Child list is not in alphabetical order',
        'To do',
        '2026-11-20',
        '2026-11-20',
        '',
        '',
        'Children show in the order they were added.'
      ],
      [
        'CL-18',
        'Video visits',
        "Won't do",
        '2026-08-22',
        '2026-10-05',
        '2026-10-05',
        '',
        'Dropped for this year. The video supplier was too expensive.'
      ],
      [
        'CL-19',
        'Move a visit: save the new time',
        'To do',
        '2026-10-10',
        '2026-12-01',
        '',
        '',
        'Taken out of CL-10 and planned for next year.'
      ],
      [
        'CL-20',
        'Booking page is slow on Monday mornings',
        'To do',
        '2026-10-26',
        '2026-11-30',
        '',
        '',
        'Takes up to eight seconds between 8 and 9 on Mondays. Bookings go through.'
      ]
    ],
    asks: [
      ['Book a visit online', true, 'CL-11 and CL-12 are out. CL-20 is slow, not a stop.'],
      ['Move a visit to another time online', false, 'CL-13 only added the page. CL-19 is not started.'],
      ['Get a reminder text the day before', false, 'CL-15 stops every text.'],
      ['Book a visit for their child', true, 'CL-16 is out.'],
      ['Choose a video visit', false, 'CL-18 was dropped.']
    ]
  },
  food: {
    title: 'Group orders for a food delivery app',
    design: `# Group orders

One person collects everyone's order by chat today and pays for all of it.

## Shared basket
People add their own dishes to one basket through a link.

## Splitting the bill
Each person pays for their own dishes.

## Deadline
The person who started the order sets a time when it closes.

## Allergies
Each person marks their allergies, and the restaurant sees them.
`,
    tickets: [
      ['FD-1', 'Group orders', 'In progress', '2026-08-01', '2026-12-18', '', '', 'Epic.'],
      [
        'FD-2',
        'Basket service for many people',
        'Done',
        '2026-08-02',
        '2026-09-01',
        '2026-09-01',
        '2026-09-08',
        'Service only. No screen uses it yet.'
      ],
      [
        'FD-3',
        'Share a basket with a link',
        'Done',
        '2026-08-20',
        '2026-10-02',
        '2026-10-02',
        '2026-10-13',
        'Creates the link and opens the basket for others.'
      ],
      [
        'FD-4',
        'Add a dish as a guest',
        'Done',
        '2026-08-21',
        '2026-10-05',
        '2026-10-05',
        '2026-10-13',
        'People add dishes from the link.'
      ],
      [
        'FD-5',
        'Two guests adding at the same second can lose a dish',
        'In progress',
        '2026-11-02',
        '2026-12-17',
        '',
        '',
        'Seen in about 1 of 900 group orders. The guest can add the dish again.'
      ],
      [
        'FD-6',
        'Each person pays their own part',
        'Done',
        '2026-09-01',
        '2026-12-04',
        '2026-12-04',
        '2027-01-19',
        'Split payment. Release date is the next app version.'
      ],
      [
        'FD-7',
        'Payment provider approval for split payments',
        'In progress',
        '2026-11-10',
        '2026-12-16',
        '',
        '',
        'Waiting for the provider to approve split payments.'
      ],
      [
        'FD-8',
        'Close the order at a set time',
        'Done',
        '2026-09-10',
        '2026-11-12',
        '2026-11-12',
        '2026-11-24',
        'The starter sets the closing time.'
      ],
      [
        'FD-9',
        'Allergy marks on each dish',
        'Done',
        '2026-09-12',
        '2026-11-13',
        '2026-11-13',
        '2026-11-24',
        'Guests can mark allergies in the basket.'
      ],
      [
        'FD-10',
        'Show allergy marks to the restaurant',
        'In review',
        '2026-09-13',
        '2026-12-15',
        '',
        '',
        'The restaurant screen does not show the marks yet.'
      ],
      [
        'FD-11',
        'Basket link preview picture',
        'Done',
        '2026-10-20',
        '2026-11-15',
        '2026-11-15',
        '2026-11-24',
        'A picture when the link is pasted in a chat.'
      ]
    ],
    asks: [
      ['Add their own dishes to one shared basket through a link', true, 'FD-3 and FD-4 are out. FD-5 is rare.'],
      ['Pay for only their own dishes', false, 'FD-6 has a release date in January 2027, after the day of the update.'],
      ['Set a time when the group order closes', true, 'FD-8 is out.'],
      [
        'Mark an allergy so that the restaurant sees it',
        false,
        'FD-9 is out, but the restaurant cannot see it until FD-10.'
      ]
    ]
  },
  chat: {
    title: 'Message search in a team chat',
    design: `# Message search

People scroll for minutes to find an old message today.

## Search
A person searches every message they can see.

## Filters
A person narrows a search by sender and by date.

## Files
A person searches inside files that were shared.

## Phones
Search works in the phone app too.

## Saved searches
A person saves a search and runs it again.
`,
    tickets: [
      [
        'CH-1',
        'Message search',
        'Done',
        '2026-06-01',
        '2026-10-20',
        '2026-10-20',
        '',
        'Epic, closed after the October release.'
      ],
      [
        'CH-2',
        'Search index',
        'Done',
        '2026-06-02',
        '2026-07-30',
        '2026-07-30',
        '2026-10-20',
        'Index of all messages.'
      ],
      [
        'CH-3',
        'Search box and results',
        'Done',
        '2026-06-20',
        '2026-09-25',
        '2026-09-25',
        '2026-10-20',
        'Search messages on the web and in the desktop app.'
      ],
      ['CH-4', 'Filter by sender', 'Done', '2026-07-01', '2026-10-01', '2026-10-01', '2026-10-20', 'Sender filter.'],
      ['CH-5', 'Filter by date', 'Done', '2026-07-01', '2026-10-02', '2026-10-02', '2026-10-20', 'Date filter.'],
      [
        'CH-6',
        'Search inside files',
        'Done',
        '2026-07-10',
        '2026-10-08',
        '2026-10-08',
        '2026-10-20',
        'Reads PDF and text files.'
      ],
      [
        'CH-7',
        'Turn off file search',
        'Done',
        '2026-11-03',
        '2026-11-04',
        '2026-11-04',
        '2026-11-04',
        'File search showed files from private channels. Removed from the product for everyone until access rules are fixed in CH-8.'
      ],
      [
        'CH-8',
        'File search respects private channels',
        'In progress',
        '2026-11-04',
        '2026-12-16',
        '',
        '',
        'Needed before file search can come back.'
      ],
      [
        'CH-9',
        'Search in the phone app',
        'To do',
        '2026-10-15',
        '2026-12-02',
        '',
        '',
        'Moved out of the epic. No date.'
      ],
      [
        'CH-10',
        'Save a search',
        'Done',
        '2026-08-01',
        '2026-10-10',
        '2026-10-10',
        '2026-10-20',
        'Saves a search in the side bar and runs it again with one click.'
      ],
      [
        'CH-11',
        'Saved searches cannot be renamed',
        'To do',
        '2026-11-12',
        '2026-11-12',
        '',
        '',
        'People have to save it again under a new name.'
      ],
      [
        'CH-12',
        'Results show old names of people who changed theirs',
        'To do',
        '2026-11-18',
        '2026-11-18',
        '',
        '',
        'Old display names in results.'
      ]
    ],
    asks: [
      ['Search their messages on the web or desktop', true, 'CH-3 is out.'],
      ['Narrow a search by sender and by date', true, 'CH-4 and CH-5 are out.'],
      ['Search inside shared files', false, 'CH-7 removed it for everyone.'],
      ['Search in the phone app', false, 'CH-9 is not started.'],
      ['Save a search and run it again', true, 'CH-10 is out. CH-11 is a nuisance, not a stop.']
    ]
  },
  photos: {
    title: 'Family photo backup',
    design: `# Family backup

Each phone in a family keeps its own photos today, and a lost phone means lost photos.

## Backup
A phone backs up its photos by itself.

## Shared album
A family sees everyone's photos in one album.

## Getting photos back
A person restores all their photos to a new phone.

## Leaving
A person who leaves the family takes a copy of their photos along.
`,
    tickets: [
      ['PH-1', 'Family backup', 'In progress', '2026-05-04', '2026-12-10', '', '', 'Epic.'],
      [
        'PH-2',
        'Automatic backup',
        'Done',
        '2026-05-05',
        '2026-07-20',
        '2026-07-20',
        '2026-08-04',
        'Backs up new photos over wifi.'
      ],
      [
        'PH-3',
        'Backup can stop when the phone has under 200 MB free',
        'In progress',
        '2026-10-01',
        '2026-12-09',
        '',
        '',
        'Some nearly full phones stop backing up until space is freed. Everyone else is fine.'
      ],
      [
        'PH-4',
        'Family album',
        'Done',
        '2026-05-20',
        '2026-08-28',
        '2026-08-28',
        '2026-09-08',
        'One album with photos from every member.'
      ],
      [
        'PH-5',
        'Album loads thumbnails twice',
        'To do',
        '2026-10-12',
        '2026-10-12',
        '',
        '',
        'Wastes some data. The album works.'
      ],
      [
        'PH-6',
        'Restore to a new phone',
        'Done',
        '2026-06-10',
        '2026-09-30',
        '2026-09-30',
        '2026-10-06',
        'Brings every photo to a new phone.'
      ],
      [
        'PH-7',
        'Restore ends with an error on every phone',
        'Done',
        '2026-10-20',
        '2026-12-08',
        '2026-12-08',
        '',
        'Since the October release, restore stops at the first photo for everyone. The fix is merged and waits for the next app release.'
      ],
      [
        'PH-8',
        'Export for a person who leaves',
        'Done',
        '2026-07-01',
        '2026-10-28',
        '2026-10-28',
        '2026-11-10',
        'A person downloads a copy of all their own photos.'
      ],
      [
        'PH-9',
        'Export file has a strange name',
        'To do',
        '2026-11-15',
        '2026-11-15',
        '',
        '',
        'The file is called export-1.zip.'
      ],
      [
        'PH-10',
        'Move storage to a cheaper provider',
        'In progress',
        '2026-09-01',
        '2026-12-01',
        '',
        '',
        'Internal. Nobody will notice.'
      ]
    ],
    asks: [
      ['Have a phone back up its photos by itself', true, 'PH-2 is out. PH-3 only hits nearly full phones.'],
      ["See everyone's photos in one family album", true, 'PH-4 is out.'],
      ['Restore all photos to a new phone', false, 'PH-7 stops it for everyone, and its fix is not out.'],
      ['Take a copy of their own photos when they leave the family', true, 'PH-8 is out.']
    ]
  },
  transit: {
    title: 'Phone tickets for city buses',
    design: `# Phone tickets

Riders buy paper tickets from a machine today.

## Buying
A rider buys a ticket on their phone.

## Showing it
A rider shows the ticket to the reader on the bus, also without internet.

## Student price
A student gets the lower price after proving once that they study.

## Refunds
A rider gets their money back for a ticket they did not use.

## Monthly pass
A rider buys a pass for a whole month.
`,
    tickets: [
      ['BUS-1', 'Phone tickets', 'In progress', '2026-04-06', '2026-12-17', '', '', 'Epic.'],
      [
        'BUS-2',
        'Buy a single ticket',
        'Done',
        '2026-04-10',
        '2026-08-14',
        '2026-08-14',
        '2026-09-01',
        'Pay by card in the app.'
      ],
      [
        'BUS-3',
        'Ticket code for the bus reader',
        'Done',
        '2026-04-12',
        '2026-08-20',
        '2026-08-20',
        '2026-09-01',
        'Shows a code that the reader on the bus accepts. The code is stored on the phone, so it works without internet.'
      ],
      [
        'BUS-4',
        'Readers on every bus',
        'Done',
        '2026-04-20',
        '2026-08-31',
        '2026-08-31',
        '2026-09-01',
        'Readers are installed on all lines.'
      ],
      [
        'BUS-5',
        'Reader needs a second try in bright sun',
        'To do',
        '2026-09-20',
        '2026-11-02',
        '',
        '',
        'Some riders have to hold the phone closer.'
      ],
      [
        'BUS-6',
        'Student price',
        'Done',
        '2026-06-01',
        '2026-11-20',
        '2026-11-20',
        '',
        'Lower price after a check.',
        [
          'Finished and tested. The city council has to approve the price before we switch it on. The vote is on 14 January 2027.'
        ]
      ],
      [
        'BUS-7',
        'Student check with universities',
        'Done',
        '2026-06-05',
        '2026-10-30',
        '2026-10-30',
        '2026-11-03',
        'Connection to the universities. Only the student price uses it.'
      ],
      [
        'BUS-8',
        'Refund an unused ticket',
        'Done',
        '2026-07-01',
        '2026-10-15',
        '2026-10-15',
        '2026-11-03',
        'A rider asks for a refund in the app and gets it on their card.'
      ],
      [
        'BUS-9',
        'Refunds can take five days',
        'To do',
        '2026-11-10',
        '2026-11-10',
        '',
        '',
        'The bank is slow. The money arrives.'
      ],
      [
        'BUS-10',
        'Monthly pass: price rules',
        'Done',
        '2026-08-01',
        '2026-10-20',
        '2026-10-20',
        '2026-11-03',
        'Rules in the price service. There is no way to buy a pass yet.'
      ],
      [
        'BUS-11',
        'Monthly pass: buy in the app',
        'In progress',
        '2026-08-02',
        '2026-12-15',
        '',
        '',
        'The screen to buy a pass.'
      ]
    ],
    asks: [
      ['Buy a ticket on their phone', true, 'BUS-2 is out.'],
      ['Show the ticket on the bus without internet', true, 'BUS-3 and BUS-4 are out.'],
      ['Get the student price', false, 'BUS-6 waits for a vote in January.'],
      ['Get a refund for an unused ticket', true, 'BUS-8 is out. BUS-9 is slow, not a stop.'],
      ['Buy a monthly pass', false, 'BUS-10 is only the rules. BUS-11 is not finished.']
    ]
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const out = process.argv[2]
  if (!out) throw new Error('node eval/projects.mjs <folder>')
  for (const [name, p] of Object.entries(projects)) {
    const dir = join(out, name)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'export.json'), JSON.stringify(p.tickets.map(row), null, 1))
    writeFileSync(join(dir, 'design.md'), p.design)
  }
}
