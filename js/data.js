/*
 * Petasia — world data. Everything the game knows about pets, enemies, realms, houses, defenses and items.
 * Plain script: attaches to globalThis.PT so it runs in the browser (double-click index.html) and in Node (tools/).
 */
(function (G) {
  'use strict';
  const PT = (G.PT = G.PT || {});

  // ───────────────────────── Classes (fighting styles) ─────────────────────────
  // range: px on the 1000-wide battlefield. aspd: attacks per second. skill: auto-cast ultimate.
  PT.CLASSES = {
    knight:   { name: 'Knight',    role: 'Frontline',  hp: 60, atk: 6,   aspd: 1.0, range: 80,  crit: 0.08, front: true,
                skill: { id: 'bash',    name: 'Biscuit Bash',      cd: 9,  desc: '400% damage and a 1.5s stun.' } },
    rogue:    { name: 'Rogue',     role: 'Striker',    hp: 38, atk: 5,   aspd: 1.7, range: 80,  crit: 0.22, front: true,
                skill: { id: 'flurry',  name: 'Nine Lives Flurry', cd: 8,  desc: 'Five swipes at 120% damage.' } },
    ranger:   { name: 'Ranger',    role: 'Archer',     hp: 30, atk: 5.5, aspd: 1.1, range: 620, crit: 0.12,
                skill: { id: 'volley',  name: 'Carrot Volley',     cd: 10, desc: '220% damage to up to 5 enemies.' } },
    tinker:   { name: 'Tinker',    role: 'Engineer',   hp: 40, atk: 4.5, aspd: 1.2, range: 480, crit: 0.1,
                skill: { id: 'overclk', name: 'Overclock!',        cd: 12, desc: 'Home defenses fire 3× faster for 4s.' },
                passive: 'Defenses deal +15% damage.' },
    mage:     { name: 'Mage',      role: 'Caster',     hp: 28, atk: 7,   aspd: 0.8, range: 560, crit: 0.1, splash: 0.35,
                skill: { id: 'storm',   name: 'Feather Storm',     cd: 11, desc: '250% damage to all enemies.' } },
    guardian: { name: 'Guardian',  role: 'Tank',       hp: 110, atk: 4.6, aspd: 0.8, range: 80,  crit: 0.05, front: true, taunt: true,
                skill: { id: 'fort',    name: 'Shell Fortress',    cd: 14, desc: 'Team takes 60% less damage for 4s.' } },
    paladin:  { name: 'Paladin',   role: 'Healer',     hp: 55, atk: 4,   aspd: 1.0, range: 90,  crit: 0.06, front: true,
                skill: { id: 'zoomies', name: 'Zoomies Blessing',  cd: 10, desc: 'Heals the team 35% and revives one pet.' } },
    spiker:   { name: 'Spikeguard',role: 'Bruiser',    hp: 75, atk: 4.5, aspd: 1.0, range: 80,  crit: 0.08, front: true, thorns: 0.4,
                skill: { id: 'roll',    name: 'Spike Roll',        cd: 9,  desc: '300% damage to the whole line.' } },
    tide:     { name: 'Tidecaller',role: 'Controller', hp: 34, atk: 5.5, aspd: 0.9, range: 560, crit: 0.1, splash: 0.25,
                skill: { id: 'bubble',  name: 'Bubble Burst',      cd: 11, desc: '180% damage to all, and slows them for 3s.' } },
    duelist:  { name: 'Duelist',   role: 'Striker',    hp: 42, atk: 6,   aspd: 2.0, range: 80,  crit: 0.25, front: true,
                skill: { id: 'dance',   name: 'Weasel War Dance',  cd: 10, desc: '+100% attack speed for 5s.' } },
    berserk:  { name: 'Berserker', role: 'Bruiser',    hp: 70, atk: 7.5, aspd: 0.9, range: 85,  crit: 0.12, front: true,
                skill: { id: 'snort',   name: 'Snort Rage',        cd: 12, desc: 'Team deals +60% damage for 5s.' } },
    sage:     { name: 'Sage',      role: 'Assassin',   hp: 32, atk: 8,   aspd: 0.7, range: 600, crit: 0.3,
                skill: { id: 'hoot',    name: 'Midnight Hoot',     cd: 13, desc: 'Finishes an enemy under 25% HP, or hits the strongest for 600%.' } },
  };

  // ───────────────────────── Species ─────────────────────────
  // starter: choosable at the beginning. unlockTier: house tier at which the Adoption Center offers it.
  // variants: colour sets [fur, accent/belly, cape]. The last variant of each is the rare "Starlit" one.
  PT.SPECIES = {
    shiba: { name: 'Shiba Inu', hero: 'Biscuit', cls: 'knight', starter: true, food: 'Bacon Strips',
      title: 'the Hearthbound Knight',
      bio: 'By day: steals socks, judges the mail carrier. By night: first through the Whisker Gate, sword raised, tail curled like a war banner.',
      variants: [
        { name: 'Red',        fur: '#d98b3f', belly: '#fbe6c8', cape: '#c0392b' },
        { name: 'Black & Tan',fur: '#3b3030', belly: '#e9c49a', cape: '#2e6fd8' },
        { name: 'Cream',      fur: '#f1dcb4', belly: '#fff7ea', cape: '#7b3fbf' },
        { name: 'Starlit',    fur: '#ffd36e', belly: '#fff8dc', cape: '#3a2a8c', star: true } ] },
    cat: { name: 'Tabby Cat', hero: 'Mochi', cls: 'rogue', starter: true, food: 'Tuna Flakes',
      title: 'the Shadowpaw',
      bio: 'Sleeps 16 hours a day — or so the owner thinks. Those are shifts. Mochi has personally knocked 3,000 Sock Goblins off the edge of the world.',
      variants: [
        { name: 'Orange Tabby', fur: '#f0a04b', belly: '#fff1dc', cape: '#3d3d58' },
        { name: 'Tuxedo',       fur: '#2b2b33', belly: '#f6f6f6', cape: '#b3203a' },
        { name: 'Grey',         fur: '#9aa2ad', belly: '#eef1f4', cape: '#1d7a6b' },
        { name: 'Starlit',      fur: '#b9a3ff', belly: '#f3edff', cape: '#ffcf4a', star: true } ] },
    bunny: { name: 'Bunny', hero: 'Clover', cls: 'ranger', starter: true, food: 'Crunchy Carrots',
      title: 'the Thistle Archer',
      bio: 'Those midnight "binkies" in the living room? Target practice. Clover\'s carrot arrows never miss, and never go to waste: she eats the ammo afterwards.',
      variants: [
        { name: 'Snow',     fur: '#f7f4f0', belly: '#ffe0e6', cape: '#2f8f4e' },
        { name: 'Chestnut', fur: '#a8754a', belly: '#f1dcc4', cape: '#d4a017' },
        { name: 'Lop Grey', fur: '#8c8c96', belly: '#e9e9ef', cape: '#c2416b' },
        { name: 'Starlit',  fur: '#ffe8f5', belly: '#ffffff', cape: '#5b4bdb', star: true } ] },
    hamster: { name: 'Hamster', hero: 'Pip', cls: 'tinker', starter: true, food: 'Sunflower Seeds',
      title: 'the Wheelwright',
      bio: 'The wheel isn\'t exercise. It\'s a generator. Pip built every cannon, barrier and sprinkler guarding the home, and keeps snacks in both cheeks for emergencies.',
      variants: [
        { name: 'Golden',  fur: '#e8a85a', belly: '#fff3e0', cape: '#2a7bd1' },
        { name: 'Panda',   fur: '#f4f1ec', belly: '#fffdf8', cape: '#222222' },
        { name: 'Cinnamon',fur: '#c26a3a', belly: '#f8dcc2', cape: '#1f9d77' },
        { name: 'Starlit', fur: '#9fe6ff', belly: '#f0fbff', cape: '#ff7ab6', star: true } ] },
    parrot: { name: 'Parrot', hero: 'Kiwi', cls: 'mage', starter: true, food: 'Mango Slices',
      title: 'the Featherwitch',
      bio: 'Repeats everything the owner says — the spoken word is magic in Petasia. Kiwi has 400 spells, most of them are just "WHO\'S A GOOD BIRD" shouted very loudly.',
      variants: [
        { name: 'Emerald',  fur: '#2fb85a', belly: '#ffe066', cape: '#d6336c', beak: '#f2b233' },
        { name: 'Scarlet',  fur: '#e2412f', belly: '#ffd24d', cape: '#2361d6', beak: '#efe3c8' },
        { name: 'Sky Blue', fur: '#3aa0e8', belly: '#ffe68a', cape: '#7a3fc0', beak: '#3a3a3a' },
        { name: 'Starlit',  fur: '#ffffff', belly: '#ffe9a8', cape: '#14b8a6', beak: '#ffb84d', star: true } ] },
    turtle: { name: 'Turtle', hero: 'Shelly', cls: 'guardian', starter: true, food: 'Leafy Greens',
      title: 'the Unbudging',
      bio: 'Moves slowly because there is no hurry: nothing has ever got past Shelly. Her shell has blocked a meteor, a stampede and, once, a toddler.',
      variants: [
        { name: 'Pond',     fur: '#7cc36b', belly: '#f2e3a5', cape: '#8b5a2b', shell: '#4f8a3c' },
        { name: 'Desert',   fur: '#c9b37a', belly: '#f6ecc9', cape: '#a83232', shell: '#8a6a38' },
        { name: 'Sea',      fur: '#5ec2c2', belly: '#e9f7ef', cape: '#2b4fa8', shell: '#2f7f88' },
        { name: 'Starlit',  fur: '#a6f0c6', belly: '#fffbe6', cape: '#ffcf4a', shell: '#6b4bd6', star: true } ] },
    corgi: { name: 'Corgi', hero: 'Waffles', cls: 'paladin', unlockTier: 1, food: 'Peanut Butter',
      title: 'the Royal Loaf',
      bio: 'Descended from the corgis who carried the first fairy knights. Waffles\' zoomies are a holy rite: every lap around the coffee table heals the whole team.',
      variants: [
        { name: 'Sable',    fur: '#d9863a', belly: '#fff3e3', cape: '#f2c230' },
        { name: 'Tricolour',fur: '#3a2f2f', belly: '#ffffff', cape: '#2f6fd1' },
        { name: 'Starlit',  fur: '#ffe2a8', belly: '#ffffff', cape: '#a442f5', star: true } ] },
    hedgehog: { name: 'Hedgehog', hero: 'Bramble', cls: 'spiker', unlockTier: 2, food: 'Mealworms',
      title: 'the Thornwall',
      bio: 'Huffs when annoyed. In Petasia, a hedgehog\'s huff is a battle cry that makes Gloomlings drop their weapons — and step on spikes.',
      variants: [
        { name: 'Classic',  fur: '#b78a5c', belly: '#f6e6cf', cape: '#3c7a3c', spikes: '#6b4a2e' },
        { name: 'Snowflake',fur: '#efe8de', belly: '#fffaf2', cape: '#2e7fd8', spikes: '#c9bfae' },
        { name: 'Starlit',  fur: '#f5c3ff', belly: '#fff2ff', cape: '#ffb703', spikes: '#7f4fd6', star: true } ] },
    goldfish: { name: 'Goldfish', hero: 'Bubbles', cls: 'tide', unlockTier: 3, food: 'Flake Feast',
      title: 'of the Endless Bowl',
      bio: 'Everyone says goldfish have a three-second memory. Bubbles remembers every Gloomling she has ever bubbled. She walks on two stubby legs inside a helmet full of water and fears nothing.',
      variants: [
        { name: 'Classic',  fur: '#ff8c2e', belly: '#ffe2bf', cape: '#1f7ac9' },
        { name: 'Calico',   fur: '#f2f2f2', belly: '#ffb27a', cape: '#c92f6b' },
        { name: 'Starlit',  fur: '#ffd84a', belly: '#fff7cc', cape: '#5a2bd1', star: true } ] },
    ferret: { name: 'Ferret', hero: 'Noodle', cls: 'duelist', unlockTier: 4, food: 'Chicken Bits',
      title: 'the Thousand Blades',
      bio: 'Steals keys. Steals hair ties. In Petasia, steals the weapons right out of enemies\' hands mid-fight. Then dooks about it.',
      variants: [
        { name: 'Sable',    fur: '#8a6346', belly: '#f3e1c9', cape: '#c93636' },
        { name: 'Albino',   fur: '#f8f4ea', belly: '#ffffff', cape: '#2f9e5b' },
        { name: 'Starlit',  fur: '#7ee0ff', belly: '#eaffff', cape: '#ff5d8f', star: true } ] },
    pug: { name: 'Pug', hero: 'Dumpling', cls: 'berserk', unlockTier: 5, food: 'Cheese Cubes',
      title: 'the Snorting Storm',
      bio: 'Snores like thunder because it IS thunder. When Dumpling snorts in Petasia, the whole team feels it in their paws and fights twice as hard.',
      variants: [
        { name: 'Fawn',     fur: '#e6c79a', belly: '#f6e4c6', cape: '#b52b2b' },
        { name: 'Black',    fur: '#2f2c2c', belly: '#4a4545', cape: '#e0a800' },
        { name: 'Starlit',  fur: '#ffcf9e', belly: '#fff0dd', cape: '#2bd1a6', star: true } ] },
    owl: { name: 'Owl', hero: 'Professor Hoot', cls: 'sage', unlockTier: 6, food: 'Night Moths (gummy)',
      title: 'Keeper of the Moonlit Library',
      bio: 'Not technically a pet. Lives in the tree outside, and adopted the family, not the other way around. Knows the true name of every Gloomling — and how to unmake it.',
      variants: [
        { name: 'Barn',     fur: '#d9b27c', belly: '#fff6e8', cape: '#3b3b8f' },
        { name: 'Snowy',    fur: '#f6f6f6', belly: '#ffffff', cape: '#2a9d8f' },
        { name: 'Starlit',  fur: '#3c2e7a', belly: '#c9b8ff', cape: '#ffd166', star: true } ] },
  };
  PT.SPECIES_ORDER = ['shiba', 'cat', 'bunny', 'hamster', 'parrot', 'turtle', 'corgi', 'hedgehog', 'goldfish', 'ferret', 'pug', 'owl'];

  // ───────────────────────── Enemies: the Grumble ─────────────────────────
  // Every Gloomling is a bad feeling from the real world that got loose in Petasia.
  // hp/atk/spd are multipliers. range > 0 = shoots from afar. shape = drawing in art.js.
  PT.ENEMIES = {
    dustling:  { name: 'Dustling',          hp: 1.0, atk: 1.0, spd: 1.0, range: 0,   shape: 'dustling',
      lore: 'Born under the sofa from forgotten crumbs and boredom. Mostly harmless. Mostly.' },
    sockgob:   { name: 'Sock Goblin',       hp: 0.7, atk: 0.9, spd: 1.7, range: 0,   shape: 'sock', raider: true,
      lore: 'Where do single socks go? Here. They are very angry about losing their partner.' },
    grumplug:  { name: 'Grumplug',          hp: 0.8, atk: 1.1, spd: 0.9, range: 360, shape: 'plug',
      lore: 'An electrical plug that never got to charge anything. Zaps out of spite.' },
    nightpuff: { name: 'Nightmare Puff',    hp: 0.9, atk: 1.0, spd: 1.2, range: 0,   shape: 'puff', fly: true,
      lore: 'A bad dream that drifted out of a pillow. Hates nightlights and gentle snoring.' },
    bathbeast: { name: 'Bath Beast',        hp: 1.6, atk: 1.2, spd: 0.7, range: 0,   shape: 'bath',
      lore: 'The embodiment of Bath Time. Every pet\'s oldest nemesis. Smells of lavender and betrayal.' },
    toaster:   { name: 'Tantrum Toaster',   hp: 1.1, atk: 1.3, spd: 0.8, range: 420, shape: 'toaster',
      lore: 'Burnt one slice of toast in 2009 and never got over it. Fires charcoal bread.' },
    mailmon:   { name: 'Mailmonger',        hp: 0.9, atk: 1.0, spd: 1.3, range: 0,   shape: 'mail', raider: true,
      lore: 'Every dog knows the truth: the mail is an invasion. These envelopes bite.' },
    gloomshrm: { name: 'Gloomshroom',       hp: 1.3, atk: 0.8, spd: 0.8, range: 0,   shape: 'shroom',
      lore: 'Sprouts wherever someone had a Monday. Releases spores of mild disappointment.' },
    cone:      { name: 'Cone-of-Shame Specter', hp: 1.0, atk: 1.2, spd: 1.1, range: 0, shape: 'cone', fly: true,
      lore: 'The ghost of every vet visit. Floats ominously. Makes everyone feel slightly embarrassed.' },
    vacuum:    { name: 'Hoovermaw',         hp: 2.0, atk: 1.4, spd: 0.6, range: 0,   shape: 'vacuum',
      lore: 'THE VACUUM. Loud. Hungry. Has eaten 14 toys. Nobody is safe.' },
    thunder:   { name: 'Thundergrump',      hp: 1.0, atk: 1.2, spd: 1.0, range: 400, shape: 'cloud', fly: true,
      lore: 'A storm cloud with a grudge. Every thunderclap at 3 a.m. — that was this guy.' },
    rustbolt:  { name: 'Rustbolt',          hp: 1.8, atk: 0.9, spd: 0.75, range: 0,  shape: 'robot',
      lore: 'A broken wind-up toy that rewound itself wrong. Clanks forward forever.' },
    doorbell:  { name: 'Doorbell Banshee',  hp: 0.8, atk: 1.4, spd: 1.2, range: 380, shape: 'bell', fly: true,
      lore: 'DING DONG. Every pet instinctively loses their mind at this sound. Now it fights back.' },
    crumbimp:  { name: 'Crumb Imp',         hp: 0.6, atk: 0.8, spd: 1.9, range: 0,   shape: 'imp', raider: true,
      lore: 'Tiny, fast and made entirely of the snacks pets were not allowed to have.' },
    muddle:    { name: 'Mud Muncher',       hp: 1.5, atk: 1.0, spd: 0.85, range: 0,  shape: 'mud',
      lore: 'Tracks paw prints into the clean kitchen and blames the dog. Pure evil.' },
    alarm:     { name: 'Alarm Clockwork',   hp: 1.2, atk: 1.1, spd: 1.0, range: 0,   shape: 'clock',
      lore: 'Rings at 6:00 a.m. on Saturdays. Its existence is the reason for the Grumble.' },
  };
  PT.ENEMY_ORDER = Object.keys(PT.ENEMIES);

  // ───────────────────────── Bosses (one per chapter of 10 stages) ─────────────────────────
  PT.BOSSES = [
    { name: 'Queen Dustina',           base: 'dustling',  quote: 'Under every sofa, my kingdom grows!' },
    { name: 'Sir Lonesock the Unpaired', base: 'sockgob', quote: 'If I cannot have a partner, NO ONE CAN!' },
    { name: 'Baron Von Bathtime',      base: 'bathbeast', quote: 'Rub-a-dub-dub... into the TUB!' },
    { name: 'The Great Hoovermaw',     base: 'vacuum',    quote: 'VRRRRRRRMMMMMMM.' },
    { name: 'Count Cone-of-Shame',     base: 'cone',      quote: 'You will wear the cone. ALL of you.' },
    { name: 'General Ding-Dong',       base: 'doorbell',  quote: 'Somebody\'s at the door. It\'s ME. Forever.' },
    { name: 'Overlord Overtoast',      base: 'toaster',   quote: 'I shall burn ALL the bread of this world!' },
    { name: 'Postmaster Gnash',        base: 'mailmon',   quote: 'Special delivery: DOOM. Sign here.' },
    { name: 'Lord Thunderclap',        base: 'thunder',   quote: 'Hide under the bed, little ones. HIDE!' },
    { name: 'Gnashgear the Rewound',   base: 'rustbolt',  quote: 'Wind me up... and watch me GO.' },
    { name: 'The Monday Mycelium',     base: 'gloomshrm', quote: 'Another week begins... forever.' },
    { name: 'Big Muddy',               base: 'muddle',    quote: 'Fresh mopped floors? Not for long.' },
    { name: 'Snoozebane the Alarming', base: 'alarm',     quote: 'BRRRRING! Rise and SHINE, weaklings!' },
    { name: 'The Crumb Tsar',          base: 'crumbimp',  quote: 'The forbidden snacks belong to ME.' },
    { name: 'Sparkfang Grumplug',      base: 'grumplug',  quote: 'Unplug the fun. Unplug the HOPE.' },
    { name: 'Dread Pillowmancer',      base: 'nightpuff', quote: 'Sleep... and dream only of baths.' },
  ];
  // Stage 100 of every realm: a Realm Lord, one of King Grumbleton's generals.
  PT.REALM_LORDS = [
    'Grumbleton\'s Herald, Lady Lint',
    'Thornmaw the Garden Glutton',
    'Admiral Soggybottom',
    'The Neon Nag',
    'Frostbite Freddy, the Cold Shoulder',
    'Sultan Sandinmyfur',
    'The Swamp Sulk',
    'Duke Downpour of the Clouds',
    'KING GRUMBLETON, Lord of Bad Days',
  ];

  // ───────────────────────── Realms & houses ─────────────────────────
  // Each house guards 100 stages of its own realm of Petasia. price is in petbucks (scaled in engine).
  PT.REALMS = [
    { house: 'Cozy Studio Apartment', realm: 'Cushion Meadows',
      sky: ['#ffd1e8', '#bfe3ff'], hill: '#9fdc9a', hill2: '#7cc88a', ground: '#78b860', deco: 'flowers', tint: '#ff9bd2',
      blurb: 'A tiny flat with one sunny window. On the other side of the Whisker Gate: rolling meadows of pillow-soft grass.',
      roster: ['dustling', 'sockgob', 'crumbimp', 'nightpuff', 'grumplug', 'mailmon', 'gloomshrm', 'bathbeast', 'cone', 'alarm'] },
    { house: 'Garden Cottage', realm: 'Bramblewild Woods',
      sky: ['#c8f0d0', '#ffe6a8'], hill: '#4f9a57', hill2: '#3d7d47', ground: '#5c8f3a', deco: 'trees', tint: '#9be37b',
      blurb: 'A cottage with a real garden! Petasia\'s mirror of it is an ancient forest where the Grumble hides in brambles.',
      roster: ['gloomshrm', 'muddle', 'sockgob', 'crumbimp', 'mailmon', 'bathbeast', 'toaster', 'thunder', 'cone', 'rustbolt'] },
    { house: 'Seaside Bungalow', realm: 'Tidepool Coast',
      sky: ['#a8e6ff', '#fff1c1'], hill: '#f1d9a0', hill2: '#e6c47e', ground: '#e8cf8e', deco: 'palms', tint: '#5ad1e6',
      blurb: 'Salt air and sandy paws. The Petasian coast is where lost bath toys wash up — and turn evil.',
      roster: ['bathbeast', 'muddle', 'thunder', 'nightpuff', 'doorbell', 'grumplug', 'vacuum', 'sockgob', 'toaster', 'alarm'] },
    { house: 'City Townhouse', realm: 'Neon Rooftops',
      sky: ['#2b2a5c', '#ff8fb1'], hill: '#3b3a72', hill2: '#29285a', ground: '#4b4a7e', deco: 'city', tint: '#ff5fd2',
      blurb: 'Three floors, two neighbours and a doorbell that never stops. Petasia\'s city never sleeps either.',
      roster: ['doorbell', 'grumplug', 'alarm', 'rustbolt', 'toaster', 'mailmon', 'vacuum', 'thunder', 'cone', 'crumbimp'] },
    { house: 'Mountain Cabin', realm: 'Frostfang Peaks',
      sky: ['#dff3ff', '#b8c8ff'], hill: '#e9f4ff', hill2: '#c6dcf5', ground: '#f4f9ff', deco: 'snow', tint: '#a8e0ff',
      blurb: 'A log cabin with a crackling fire. Outside, the Petasian peaks where the Cold Shoulder rules.',
      roster: ['thunder', 'rustbolt', 'nightpuff', 'cone', 'alarm', 'bathbeast', 'vacuum', 'gloomshrm', 'dustling', 'doorbell'] },
    { house: 'Desert Villa', realm: 'Sunscale Dunes',
      sky: ['#ffd98f', '#ff9e6b'], hill: '#f0b866', hill2: '#d99a4a', ground: '#e9b46a', deco: 'cactus', tint: '#ffb347',
      blurb: 'Warm tiles to nap on all day. The dunes beyond hide the Sultan who puts sand in every pet\'s fur.',
      roster: ['muddle', 'toaster', 'crumbimp', 'rustbolt', 'mailmon', 'thunder', 'sockgob', 'grumplug', 'vacuum', 'cone'] },
    { house: 'Lakeside Manor', realm: 'Moonlit Marsh',
      sky: ['#1d2b4f', '#6b5aa8'], hill: '#2f4a5a', hill2: '#203845', ground: '#2f5a4a', deco: 'reeds', tint: '#b38cff',
      blurb: 'A grand house on still water. Petasia\'s marsh glows with moon-lilies and sulking swamp spirits.',
      roster: ['nightpuff', 'gloomshrm', 'muddle', 'bathbeast', 'cone', 'thunder', 'doorbell', 'alarm', 'vacuum', 'rustbolt'] },
    { house: 'Sky Mansion', realm: 'Cloudreach Isles',
      sky: ['#bfe9ff', '#ffffff'], hill: '#ffffff', hill2: '#e6f3ff', ground: '#f0f7ff', deco: 'clouds', tint: '#7fd3ff',
      blurb: 'A mansion so tall it touches the clouds. Petasia\'s floating isles are the last line before the Grumble Citadel.',
      roster: ['thunder', 'doorbell', 'cone', 'nightpuff', 'vacuum', 'alarm', 'rustbolt', 'toaster', 'grumplug', 'bathbeast'] },
    { house: 'Starlight Castle', realm: 'Starfall Citadel',
      sky: ['#0f0c29', '#302b63'], hill: '#24243e', hill2: '#1a1a30', ground: '#2c2c54', deco: 'stars', tint: '#ffd700',
      blurb: 'A real castle. At its heart, the brightest Hearthstone ever — and King Grumbleton wants it more than anything.',
      roster: ['vacuum', 'alarm', 'doorbell', 'bathbeast', 'cone', 'rustbolt', 'thunder', 'toaster', 'nightpuff', 'mailmon'] },
  ];
  // After the last realm, the game continues in the Endless Gloomrift (the castle realm, recoloured, ever harder).

  // ───────────────────────── Home defenses ─────────────────────────
  PT.DEFENSES = {
    barrier:   { name: 'Blanket-Fort Barrier', icon: '🛡️', tier: 0, desc: 'Shields the home.' },
    cannon:    { name: 'Tennis-Ball Cannon',   icon: '🎾', tier: 0, desc: 'Shoots the nearest enemy.' },
    sprinkler: { name: 'Garden Sprinkler',     icon: '💦', tier: 1, desc: 'Slows and splashes enemies near the home.' },
    vacuum:    { name: 'Robo-Vac Sentry',      icon: '🤖', tier: 2, desc: 'Hits every enemy every 6s.' },
    laser:     { name: 'Laser-Pointer Tower',  icon: '🔴', tier: 3, desc: 'Burns the toughest enemy.' },
    dispenser: { name: 'Treat Dispenser',      icon: '🦴', tier: 4, desc: 'Heals the team every 2s.' },
    bell:      { name: 'Dinner Bell',          icon: '🔔', tier: 5, desc: 'Pets attack faster.' },
  };
  PT.DEFENSE_ORDER = Object.keys(PT.DEFENSES);

  // ───────────────────────── Home improvements ─────────────────────────
  // Renovations you can see on the house. Each has 20 levels. c0 = price of the first level.
  PT.IMPROVEMENTS = {
    fence:   { name: 'Picket Fence',     icon: '🪵', max: 20, c0: 120, per: 'less damage to the home', val: (l) => 2 * l + '%',
      desc: 'Enemies hit the home for less.' },
    garden:  { name: 'Flower Garden',    icon: '🌷', max: 20, c0: 200, per: 'more Petbucks', val: (l) => 3 * l + '%',
      desc: 'Earn more Petbucks.' },
    beds:    { name: 'Cozy Pet Beds',    icon: '🛏️', max: 20, c0: 150, per: 'nap time when knocked out', val: (l) => (10 - 0.3 * l).toFixed(1) + 's',
      desc: 'Knocked-out pets recover sooner.' },
    lantern: { name: 'Porch Lanterns',   icon: '🏮', max: 20, c0: 250, per: 'pet attack', val: (l) => '+' + 2.5 * l + '%',
      desc: 'Pets hit harder.' },
    kitchen: { name: 'Treat Kitchen',    icon: '🍳', max: 20, c0: 300, per: 'cheaper feeding', val: (l) => 1.5 * l + '%',
      desc: 'Cheaper level-ups.' },
    night:   { name: 'Night-Light Tower',icon: '🌟', max: 20, c0: 180, per: 'extra offline time', val: (l) => '+' + 0.5 * l + 'h',
      desc: 'Earn offline for longer.' },
  };
  PT.IMPROVE_ORDER = Object.keys(PT.IMPROVEMENTS);

  // ───────────────────────── Items ─────────────────────────
  PT.RARITIES = [
    { name: 'Common',    color: '#b9c0c9', mul: 1.0 },
    { name: 'Sturdy',    color: '#5fd068', mul: 1.5 },
    { name: 'Rare',      color: '#4aa8ff', mul: 2.3 },
    { name: 'Epic',      color: '#b06bff', mul: 3.5 },
    { name: 'Legendary', color: '#ffae2b', mul: 5.4 },
    { name: 'Mythic',    color: '#ff4d6d', mul: 8.5 },
  ];
  PT.ITEM_WORDS = {
    weapon: { icon: '⚔️', nouns: ['Blade', 'Claws', 'Wand', 'Hammer', 'Spear', 'Bow', 'Scepter', 'Fang'] },
    armor:  { icon: '🛡️', nouns: ['Vest', 'Cuirass', 'Harness', 'Cloak', 'Bandana', 'Plate', 'Sweater', 'Mail'] },
    charm:  { icon: '📿', nouns: ['Collar', 'Tag', 'Bell', 'Amulet', 'Charm', 'Ribbon', 'Pawprint', 'Locket'] },
  };
  PT.ITEM_PREFIX = [
    ['Squeaky', 'Plush', 'Chewed', 'Fluffy', 'Patched'],          // Common
    ['Sturdy', 'Kibble-Forged', 'Rubber', 'Knitted', 'Bouncy'],    // Sturdy
    ['Moonstone', 'Whisker-Woven', 'Glimmer', 'Tidal', 'Sunlit'],  // Rare
    ['Hearthfire', 'Starbone', 'Thunderpaw', 'Velvet', 'Frostfur'],// Epic
    ['Golden Bone', 'Dragonwhisker', 'Aurora', 'Celestial', 'Petasian'], // Legendary
    ['Moth-Queen\'s', 'Eternal', 'World-Hug', 'Infinite Zoomies', 'Grumblebane'], // Mythic
  ];

  // Lines pets shout in battle (randomly, now and then).
  PT.BARKS = {
    knight:   ['For the Hearthstone!', 'Bork bork, FORWARD!', 'Not on my watch!', 'Who\'s a good knight? ME!'],
    rogue:    ['Nya-ha!', 'Too slow~', 'I was napping. Now I\'m not.', '*knocks enemy off table*'],
    ranger:   ['Bullseye!', 'Binky barrage!', 'Carrots away!', 'Thump thump!'],
    tinker:   ['Cannon online!', 'Cheek-pouch reload!', 'Wheel at full power!', 'Squeak of science!'],
    mage:     ['WHO\'S A GOOD BIRD!', 'Pretty bird SMASH!', 'Hello! HELLO!', 'Feathers of FURY!'],
    guardian: ['Shell up!', 'Get behind me.', 'Slow... and... steady.', 'You shall not pass.'],
    paladin:  ['ZOOMIES!', 'Heals for everyone!', 'Loaf mode: ON!', 'Sploot of light!'],
    spiker:   ['*huff*', 'Prickly!', 'Don\'t touch me!', 'Spin to win!'],
    tide:     ['Blub!', 'Bubble trouble!', 'I forgot fear!', 'Splish SPLASH!'],
    duelist:  ['Dook dook!', 'Yoink!', 'War dance!', 'Mine now!'],
    berserk:  ['SNORRRT!', '*wheeze* CHARGE!', 'Smoosh time!', 'GRRR-snort!'],
    sage:     ['Hoo hoo.', 'I know your name...', 'Silence.', 'Wisdom strikes.'],
  };

  PT.STORY = [
    { t: 'Every home has a Hearthstone.', s: 'A warm light made of every cuddle and treat. Only pets can see it.' },
    { t: 'And every Hearthstone is hunted.', s: 'Behind the Whisker Gate, the Grumble gathers: lost socks, bath-time dread, 6 a.m. alarms.' },
    { t: 'So when you leave for work…', s: '…your pet stands up, straps on a tiny sword and steps through the Gate.' },
    { t: 'They are the Hearthguard.', s: 'They never tell you. Now it\'s your turn to help them.' },
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
