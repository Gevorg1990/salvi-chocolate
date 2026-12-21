// Montrose local time. Each item is [opening, closing], with hours in 24-hour format.
// Use null for a closed day. Dates in specialHours override the weekly schedule.
const salviHours = {
  weekly: {
    Monday:    ['09:00', '21:00'],
    Tuesday:   ['09:00', '21:00'],
    Wednesday: ['09:00', '21:00'],
    Thursday:  ['09:00', '21:00'],
    Friday:    ['09:00', '21:00'],
    Saturday:  ['09:00', '21:00'],
    Sunday:    ['09:00', '21:00'],
  },
  specialHours: {
    // '2027-01-01': ['10:00', '20:00'],
    // '2027-01-02': null,
  }
};

// The static site builder reads the same schedule as the browser.
if (typeof module !== 'undefined') module.exports = salviHours;
