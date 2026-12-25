// What each room is for. The generator uses this to choose a room that suits its
// place on the map and the rooms around it. Every room has one kind. A room that is
// missing here can appear anywhere, but is never preferred.
export default {
  // Where you arrive from outside. The first room of a map is one of these, if one fits.
  gate: [
    // castle
    "Garden Loggia",
    "Covered Bridge",
    "Grand Staircase",
    "Porters' Lodge",
    "Turret Stair",
    "Petitioners' Wait",
    // garrison
    "Citadel Gate",
    "Cavalry Gate",
    "Portcullis Passage",
    "Sally Port",
    "Drawbridge Pit",
    "Traitor's Postern",
    "Watchword Gate",
    "Ambush Gate",
    "Sentry Nook",
    // crypt
    "Pharaoh's Descent",
    "Round Barrow",
    "Robbed Grave",
    // temple
    "Pylon of the Sun",
    "Temple Forecourt",
    "Temple Porch",
    "Traveler's Prayer Room",
    // arcane
    "Portal Nexus",
    "Hall of Four Portals",
    "Sleeping Portal",
    // depths
    "Mountain Gate",
    "Pit Head",
    "Twin Hoists",
    "Ladder Shaft",
    "Bent Culvert",
    // wilds
    "Fallen Watchtower",
    "Overgrown Arcade",
    "Tidal Cave",
    "Mudslide",
    "Whistling Crevice",
    // rogues
    "Hidden Quay",
    "Smugglers' Landing",
    "Stage Door",
  ],
  // The climax of a map. The last room of a map is one of these, if one fits.
  final: [
    // castle
    "Throne Room",
    "Audience Hall",
    "Crown Vault",
    // garrison
    "Arena of Red Sand",
    "Warden's Eye",
    // crypt
    "Rotunda of Kings",
    "Royal Mausoleum",
    "Giant's Grave",
    "Last Threshold",
    "Knights' Vault",
    "Canopic Room",
    "Urn Rotunda",
    // temple
    "Cathedral of First Light",
    "Heart of the Ziggurat",
    "Behind Three Veils",
    "Hall of Faceless Idols",
    "Serpent Sanctum",
    "Reliquary Hall",
    // arcane
    "Grand Observatory",
    "Summoning Chamber",
    "Archmage's Suite",
    "Golem Cradle",
    "Sealed Archive",
    // depths
    "Hall of the Clans",
    "Runesmith's Forge",
    "Oath Forge",
    // wilds
    "Lair of the Old Wyrm",
    "Brood Nest",
    "Bear Den",
    // rogues
    "Guildhall of Shadows",
    "Guildmaster's Vault",
    "Three Locks",
    "Decoy Vault",
  ],
  // Guard posts, defenses and traps.
  guard: [
    // garrison
    "Triangle Fort",
    "Four Point Bastion",
    "Crossfire Passage",
    "Gauntlet of Gates",
    "Hard Questions",
    "Signal Tower",
    "Watch House",
    "Catapult Platform",
    "Guard Relay",
    "Sentinel Spiral",
    "Execution Yard",
    "Corner Tower",
    "Arrow Loop Post",
    // arcane
    "Rune Lock",
    // rogues
    "Trapdoor Hall",
    "Lookout's Garret",
  ],
  // Corridors, stairs, galleries and other rooms that lead somewhere else.
  link: [
    // castle
    "Long Gallery",
    "Statue Gallery",
    "Enfilade of State",
    "Whispering Gallery",
    "Mirror Gallery",
    "Servants' Passage",
    "Armor Gallery",
    "Imperial Staircase",
    "Hairpin Stair",
    // garrison
    "Siege Tunnel",
    "Rampart Walk",
    // crypt
    "Catacomb Galleries",
    "Necropolis Street",
    "Ossuary Lanes",
    "Loculi Corridor",
    "Walled Anchorites",
    "Bone Chute Passage",
    "Groined Undercroft",
    "Bone Pit Landing",
    // temple
    "Penitents' Way",
    "Row of Shrines",
    "Pilgrim Stations",
    "Hall of Veils",
    "Lantern Corridor",
    "Cantors' Gallery",
    // arcane
    "Nine Door Riddle",
    "Planar Crossroads",
    "Mirror Chambers",
    "Twin Spiral",
    "Thunderbolt Walk",
    "Observer's Passage",
    "Prism Cell",
    // depths
    "Spiral Ramp",
    "Sewer Junction",
    "Long Drop Bridge",
    "Forked Lode",
    "Stepped Stope",
    "Timbered Drift",
    "Lock Staircase",
    "Slag Tunnel",
    "Quarry Steps",
    "Ventilation Hub",
    "Collapsed Gallery",
    "Crossed Drifts",
    // wilds
    "Winding Cave",
    "Fissure Caves",
    "Dripping Cave",
    "Root Tunnel",
    "Thorn Tunnel",
    "Centipede Crawl",
    "Fallen Column Cave",
    "Mole's Elbow",
    // rogues
    "Escape Tunnel",
    "Pickpocket Alley",
    "Cutthroat Crossing",
    "Blind Handover",
  ],
  // Rooms where many people meet, and large open spaces.
  hall: [
    // castle
    "Great Keep",
    "Oval Salon Suite",
    "Fountain Court",
    "Masquerade Ballroom",
    "Conservatory",
    "Royal Tennis Court",
    "Trophy Room",
    "Music Room",
    // garrison
    "Dueling Floor",
    "Longshot Range",
    // crypt
    "Hall of Ancestors",
    // temple
    "Quarter Moon Hall",
    "Choir of Echoes",
    "Lotus Pavilion",
    // arcane
    "Lecture Theater",
    "Crystal Lattice",
    "Proving Grounds",
    "Hall of Illusions",
    "Wand Range",
    "Chessboard Hall",
    // wilds
    "Sunken Villa",
    "Cavern of Stone Arches",
    "Crystal Geode",
    "Stone Heart Cave",
    "Mushroom Ring",
    // rogues
    "Midnight Market",
    "Theater of Masks",
    "Gambling Den",
    "Auction Pit",
    "Loaded Dice",
    "Bare-Knuckle Ring",
  ],
  // Rooms to eat in.
  dining: [
    // castle
    "Banquet Hall",
    // garrison
    "Mess Hall",
    // temple
    "Refectory Range",
    // rogues
    "Crooked Tankard",
  ],
  // Rooms to cook in.
  kitchen: [
    // castle
    "Roasting House",
    "Great Kitchen",
    "Castle Bakery",
    // rogues
    "Thieves' Kitchen",
  ],
  // Cellars, armories and warehouses.
  store: [
    // castle
    "Wine Cellar",
    "Cold Larder",
    "Linen Room",
    // garrison
    "Siege Armory",
    "Powder Casemates",
    "Weapon Cage",
    "Quartermaster's Office",
    // arcane
    "Spark Jar Row",
    "Flask Room",
    "Potion Pantry",
    // depths
    "Tramway Depot",
    "Loading Tunnel",
    "Tool Crib",
    "Blasting Powder Store",
    "Ore Chute",
    // wilds
    "Rooted Cellar",
    // rogues
    "Smugglers' Warehouse",
    "Contraband Cellars",
    "Stash Corridor",
    "Fence's Shop",
    "Pawnbroker's Cage",
    "Rum Cellar",
  ],
  // Bedrooms, barracks and other rooms where people live.
  living: [
    // castle
    "Royal Apartments",
    "Queen's Rooms",
    "Servants' Quarters",
    "Royal Bedchamber",
    "Guest Wing",
    "Robing Room",
    "Lady's Solar",
    "Winter Parlor",
    "Heirs' Nursery",
    // garrison
    "Barracks of the Ninth",
    "Field Hospital",
    "Commandant's Rooms",
    "Snoring Row",
    "Captain's Quarters",
    // temple
    "Voiceless Cloister",
    "Hermit's Cell",
    // arcane
    "Novices' Wing",
    "Apprentice Cells",
    // depths
    "Miners' Camp",
    // rogues
    "Tenement of Thieves",
    "Courtyard Den",
    "Safehouse Row",
    "Roof Rat Nest",
  ],
  // Baths, wells, springs and cisterns.
  water: [
    // castle
    "Marble Baths",
    "Laundry and Well",
    "Bathing Suite",
    "King's Privy",
    // crypt
    "Drowned Undercroft",
    // depths
    "Great Cistern",
    "Sluice Works",
    "Three Drain Basin",
    "Aqueduct Channels",
    "Pump Room",
    "Hissing Fumaroles",
    "Valve Chamber",
    "Flood Lock",
    "Spillway Gates",
    // wilds
    "Hot Spring Cave",
    "Bitter Spring",
  ],
  // Rooms where people keep animals.
  stable: [
    // castle
    "Falcon Mews",
    "Palace Stables",
    "Dovecote",
    // garrison
    "Warhound Pens",
    // arcane
    "Menagerie",
  ],
  // Prisons and cages.
  cells: [
    // garrison
    "Rattlechain Block",
    "Fan Prison",
    "Solitary",
    "Transit Cells",
    "Debtors' Cells",
    "Brig",
    "Listening Cells",
    "Oubliette",
    "Vagrants' Lockup",
    // temple
    "Penance Cells",
    // arcane
    "Specimen Cells",
    "Moon Phase Cells",
    // rogues
    "Kidnappers' Hideout",
  ],
  // Chapels, altars and other places of worship.
  shrine: [
    // castle
    "Private Oratory",
    // crypt
    "Hexagon Bone Chapel",
    "Coffin Chapel",
    "Weeping Chapel",
    "Offering Shaft",
    "Martyr's Canopy",
    // temple
    "Pillared Sanctuary",
    "Five Dome Church",
    "Vesper Star Shrine",
    "Trefoil Chapel",
    "Hypostyle Shrine",
    "Church of Twin Altars",
    "Everburning Sanctuary",
    "Choir Screen Church",
    "Hollow Oracle",
    "Stair of Offerings",
    "Chapel of Three Saints",
    "Whispered Sins",
    "Font Chapel",
    "Lady Chapel",
    "Eightfold Baptistery",
    "Shrine of Lamps",
    "Hushed Choir",
    "Votive Niches",
    "Icon Screen",
    "Shattered Idol Shrine",
    "Cruciform Oratory",
    "Three Candle Niche",
    // wilds
    "Strangled Shrine",
    "Ruined Chapel",
  ],
  // Graves and burial chambers.
  tomb: [
    // crypt
    "Buried Court",
    "Ossuary of Eight Saints",
    "Switchback Tomb",
    "Columbarium",
    "Tomb of the Twins",
    "False Door Tomb",
    "Plague Vault",
    "Ship Burial",
    "Tomb of Nine Steps",
    "Silent Procession",
    "Feuding Families",
    "Tomb of the Architect",
    "Hall of Urns",
    "Twin Sarcophagi",
    "Quartered Tomb",
    "Family Crypt",
    "Charnel House",
    "Lovers' Tomb",
    "Restless Coffins",
    "Lowered Coffin",
    "Pauper's Grave",
  ],
  // Libraries, offices and rooms to think in.
  study: [
    // castle
    "Chancery",
    "Overheard Council",
    "Oriel Study",
    // temple
    "Scriptorium",
    // arcane
    "Folio Library",
    "Orrery Room",
    "Round Library",
    "Scholars' Carrels",
    "Scrying Chamber",
    "Star Chart Room",
    "Golden Section Study",
    "Map Room",
    "Library Stack",
    "Wizard's Tower",
    "Miniature Observatory",
    // rogues
    "Money Changers",
    "Counting House",
  ],
  // Laboratories, forges, mills and mines.
  workshop: [
    // garrison
    "Farrier's Smithy",
    // crypt
    "Embalmers' Workshop",
    "Cremation Hall",
    // arcane
    "Elemental Laboratories",
    "Storm Conductor Hall",
    "Alchemist's Laboratory",
    "Potion Brewery",
    "Ether Laboratory",
    "Focus Chamber",
    // depths
    "Casting Floor",
    "Crushing Mill",
    "Crane Hall",
    "Kiln Yard",
    "Water Wheel Hall",
    "Boiler House",
    "Silver Seam",
    "Smelter's Throat",
    "Cart Workshop",
    "Bellows Room",
    "Horseshoe Forge",
    "Winch House",
    // rogues
    "Forger's Studio",
    "Moonshine Still",
  ],
  // Treasure and secrets.
  vault: [
    // castle
    "Curio Cabinet",
    // crypt
    "Hidden Phylactery",
    // temple
    "Ring Labyrinth",
    "Vestry and Treasury",
    "Relic Vault",
    // arcane
    "Clockwork Vaults",
    "Sigil Vault",
    // rogues
    "Lost Loot Maze",
    "Grave Robbers' Cache",
    "Behind the Bookcase",
    "Dead Drop",
    "Bolt-Hole",
  ],
  // Dens and nests.
  lair: [
    // wilds
    "Glowcap Caverns",
    "Giant Anthill",
    "Honeycomb Hive",
    "Badger Sett",
    "Bat Roost",
    "Tangled Warren",
    "Wolf Rock",
    "Owl Hollow",
    "Crab Hole",
    "Hollow Stump",
    "Coiled Burrow",
    "Fox Den",
    "Coney Burrow",
  ],
};
