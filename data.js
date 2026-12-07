// =====================================================================
//  Leonida 100% Tracker — CATALOG
//  The 35 requirements exactly as shown on the in-game
//  "100% Completion" stats screen (Story & Tasks / Exploration &
//  Activities / Discovery).
//
//  required : the minimum the game asks for (number shown after "/")
//  total    : how many exist on the map (from community guides, may be
//             wrong; editable in the app). totalKnown=false = unverified.
//  sections : optional split of sub-items (e.g. two shooting ranges)
//  items    : optional array of real location names (index 0 = #1).
//             Adding names later keeps progress: sub-items are stored
//             by number (#1, #2...), never by name.
//
//  IDs must NEVER change once published (progress is keyed on them).
// =====================================================================
window.CATALOG = {
  version: 1,
  regions: [
    "Vice City",
    "Leonida Keys",
    "Grassrivers",
    "Port Gellhorn",
    "Ambrosia",
    "Mount Kalaga"
  ],
  groups: [
    {
      id: "story",
      name: "Story & Tasks",
      tasks: [
        { id: "story-completion", name: "Story Completion", type: "single" },
        { id: "optional-tasks", name: "Optional Tasks Completed", type: "list", required: 100, total: 100, totalKnown: false },
        { id: "gang-operations", name: "Gang Operations Cleared", type: "list", required: 39, total: 39, totalKnown: true },
        { id: "bank-jobs", name: "Bank Jobs Fully Completed", type: "list", required: 22, total: 22, totalKnown: true },
        { id: "payday-loan-jobs", name: "Payday Loan Jobs Fully Completed", type: "list", required: 7, total: 7, totalKnown: true },
        { id: "smash-n-grabs", name: "Smash 'n' Grabs Fully Completed", type: "list", required: 34, total: 35, totalKnown: true },
        { id: "stick-ups", name: "Stick Ups Fully Completed", type: "list", required: 50, total: 91, totalKnown: true },
        { id: "narcotics-fenced", name: "Narcotics Fenced", type: "money", required: 100000 },
        { id: "jewelry-fenced", name: "Jewelry Fenced", type: "money", required: 100000 },
        { id: "marked-bills-fenced", name: "Marked Bills Fenced", type: "money", required: 250000 },
        { id: "vaults-hit", name: "Vaults Hit", type: "list", required: 8, total: 8, totalKnown: true },
        { id: "vehicles-fenced", name: "Vehicles Fenced", type: "money", required: 200000 }
      ]
    },
    {
      id: "exploration",
      name: "Exploration & Activities",
      tasks: [
        { id: "kenton-sets", name: "Kenton Sets Completed", type: "list", required: 5, total: 7, totalKnown: true },
        { id: "card-sets", name: "Collectible Card Sets Found", type: "list", required: 15, total: 18, totalKnown: true },
        { id: "waink", name: "WAiNK Locations Scanned", type: "list", required: 100, total: 108, totalKnown: false },
        { id: "underwater", name: "Underwater Discoveries Found", type: "list", required: 33, total: 33, totalKnown: true },
        { id: "magazines", name: "Magazines, Books & Comics Found", type: "list", required: 30, total: 34, totalKnown: true },
        { id: "meditation", name: "Meditation Spots Completed", type: "list", required: 15, total: 15, totalKnown: false },
        { id: "flamingos", name: "Cocaine Flamingos Destroyed", type: "list", required: 100, total: 125, totalKnown: true },
        { id: "playlists", name: "Unique Playlists Completed", type: "list", required: 2, total: 2, totalKnown: false },
        { id: "styles", name: "Discovered Styles", type: "list", required: 70, total: 70, totalKnown: false },
        { id: "unique-races", name: "Unique Races Won", type: "list", required: 30, total: 40, totalKnown: true },
        { id: "race-challenges", name: "Race Challenge Gold Medals", type: "list", required: 10, total: 13, totalKnown: true },
        {
          id: "shooting-range", name: "Shooting Range Gold Medals", type: "list", required: 42, total: 42, totalKnown: true,
          sections: [
            { name: "Griffin Shooting Range", short: "Griffin", count: 18 },
            { name: "Rodgers Ranch", short: "Rodgers", count: 24 }
          ]
        },
        { id: "video-games", name: "Video Games Played", type: "list", required: 4, total: 4, totalKnown: true },
        { id: "pool", name: "Pool Opponents Defeated", type: "list", required: 5, total: 7, totalKnown: true },
        { id: "mini-golf", name: "Mini Golf Locations Played", type: "list", required: 2, total: 3, totalKnown: true },
        { id: "basketball", name: "Basketball Hoops", type: "list", required: 90, total: 100, totalKnown: true },
        { id: "drone-trials", name: "Drone Time Trials Completed", type: "list", required: 42, total: 42, totalKnown: false },
        { id: "stunts", name: "Stunts Completed", type: "list", required: 300, total: 397, totalKnown: true },
        { id: "challenges", name: "Challenges Completed", type: "list", required: 70, total: 80, totalKnown: false },
        { id: "bret-decks", name: "Bret's Target Decks", type: "list", required: 15, total: 15, totalKnown: false }
      ]
    },
    {
      id: "discovery",
      name: "Discovery",
      tasks: [
        { id: "vehicles", name: "Base Model Vehicles", type: "list", required: 200, total: 277, totalKnown: true },
        { id: "weapons", name: "Standard Issue Weapons", type: "list", required: 50, total: 66, totalKnown: true },
        { id: "animals", name: "Animals", type: "list", required: 100, total: 255, totalKnown: true }
      ]
    }
  ]
};

// Starting point = the in-game stats screen on 2026-12-07 (71.5%).
// Only used the very first time the app opens (no saved progress yet).
window.STARTING_PROGRESS = {
  ingame: 71.5,
  single: { "story-completion": true },
  money: {
    "narcotics-fenced": 36730,
    "jewelry-fenced": 100000,
    "marked-bills-fenced": 250000,
    "vehicles-fenced": 200000
  },
  base: {
    "optional-tasks": 100, "gang-operations": 4, "bank-jobs": 7, "payday-loan-jobs": 2,
    "smash-n-grabs": 14, "stick-ups": 6, "vaults-hit": 5,
    "kenton-sets": 0, "card-sets": 0, "waink": 1, "underwater": 2, "magazines": 12,
    "meditation": 1, "flamingos": 0, "playlists": 0, "styles": 6, "unique-races": 12,
    "race-challenges": 0, "shooting-range": 2, "video-games": 3, "pool": 0, "mini-golf": 1,
    "basketball": 2, "drone-trials": 1, "stunts": 8, "challenges": 21, "bret-decks": 0,
    "vehicles": 200, "weapons": 50, "animals": 22
  }
};
