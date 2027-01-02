#!/usr/bin/env node
/**
 * Deterministically compiles Cambridge A1 Movers 2, 3, and 4 (9 tests:
 * mv2-01..03, mv3-01..03, mv4-01..03) from verified Answer Keys + R2 manifests
 * into canonical schemaVersion 2 ExamData JSONs under data/exams/movers/.
 *
 * Usage:
 *   node scripts/compile-movers234.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const MANIFEST_DIR = path.join(ROOT, "work", "movers", "manifests");
const OUT_DIR = path.join(ROOT, "data", "exams", "movers");

const PALETTE = [
  { id: "red", label: "Red", hex: "#ef4444" },
  { id: "blue", label: "Blue", hex: "#3b82f6" },
  { id: "green", label: "Green", hex: "#22c55e" },
  { id: "yellow", label: "Yellow", hex: "#eab308" },
  { id: "orange", label: "Orange", hex: "#f97316" },
  { id: "purple", label: "Purple", hex: "#a855f7" },
  { id: "pink", label: "Pink", hex: "#ec4899" },
  { id: "brown", label: "Brown", hex: "#a16207" },
  { id: "black", label: "Black", hex: "#18181b" },
  { id: "grey", label: "Grey", hex: "#71717a" },
];

const ABC_OPTIONS = [
  { id: "a", text: "A" },
  { id: "b", text: "B" },
  { id: "c", text: "C" },
];

const AH_OPTIONS = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => ({
  id,
  text: id.toUpperCase(),
}));

const EXAMS = [
  // =========================================================================
  // MOVERS 2
  // =========================================================================
  {
    id: "mv2-01",
    title: "Movers 2 - Test 1",
    audioPath: "movers/mv2-01/Movers-2-1.m4a",
    lp1: [
      ["Clare", "girl feeding the sheep"],
      ["Jack", "boy walking up the field, near the cows"],
      ["Peter", "man building the wall"],
      ["Zoe", "girl riding on the horse"],
      ["Julia", "woman carrying vegetables, behind the tractor"],
    ],
    lp2: [
      ["Gate"],
      ["Friday", "Fridays"],
      ["98", "ninety-eight"],
      ["weather"],
      ["rainbow", "a rainbow"],
    ],
    lp3: {
      exampleUsed: ["e"],
      exampleSummary: "Example: library → E",
      items: [
        ["park", "f"],
        ["station", "b"],
        ["sports centre", "d"],
        ["cinema", "a"],
        ["shopping centre", "g"],
      ],
    },
    lp4: ["c", "b", "a", "b", "b"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - top of the round table" },
      { kind: "color", color: "yellow", note: "yellow - star on the floor" },
      { kind: "text", texts: ["SALAD"], note: "SALAD - under 'Choose a'" },
      { kind: "color", color: "orange", note: "orange - cup carried by the woman on a tray" },
      { kind: "color", color: "purple", note: "purple - scarf on the customer by the door" },
    ],
    rwp1: [
      ["a film star", "film star"],
      ["mountains"],
      ["a picnic", "picnic"],
      ["a doctor", "doctor"],
      ["a forest", "forest"],
    ],
    rwp2: ["c", "a", "b", "c", "a", "b"],
    rwp3: {
      blanks: [["grass"], ["run"], ["parents"], ["hungry"], ["pie"]],
      q6Options: [
        "Dan and the pear tree",
        "Mrs Cook's pet donkey",
        "Julia's very good idea",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["first", "here", "sometimes"], ans: "c" },
      { opts: ["with", "of", "at"], ans: "b" },
      { opts: ["these", "both", "lots"], ans: "a" },
      { opts: ["wait", "waited", "waiting"], ans: "a" },
      { opts: ["theirs", "them", "their"], ans: "c" },
    ],
    rwp5: [
      ["shopping", "driving"],
      ["car", "small car", "little car"],
      ["milk and eggs"],
      ["website", "good website"],
      ["sunny places", "sunny holiday places"],
      ["homework"],
      ["help"],
    ],
    rwp6: {
      q1: ["playing", "playing with a dog", "looking at a dog", "smiling at a dog"],
      q2: ["door", "red door"],
      q3: [
        "a pink jacket",
        "a jacket",
        "yellow boots",
        "boots",
        "a pink hat",
        "a hat",
        "a purple skirt",
        "a skirt",
        "a yellow T-shirt",
        "a T-shirt",
      ],
      q4: [
        "sandwiches",
        "drinks",
        "salad",
        "juice",
        "orange juice",
        "apple juice",
        "tea",
      ],
      s5: "There is a bag next to the seat.",
      s6: "A woman has got a small dog.",
    },
  },
  {
    id: "mv2-02",
    title: "Movers 2 - Test 2",
    audioPath: "movers/mv2-02/Movers-2-2.m4a",
    lp1: [
      ["Charlie", "boy in the blue jacket, ice skating"],
      ["Zoe", "girl in the yellow hat, on the mountain"],
      ["Jim", "boy eating noodles"],
      ["Paul", "boy making a snowman"],
      ["Clare", "girl with a hot drink"],
    ],
    lp2: [
      ["Eagle"],
      ["donkeys", "donkey", "some donkeys"],
      ["catch"],
      ["pancakes", "pancake"],
      ["Grace"],
    ],
    lp3: {
      exampleUsed: ["c"],
      exampleSummary: "Example: market → C",
      items: [
        ["circus", "d"],
        ["farm", "g"],
        ["swimming pool", "a"],
        ["forest", "h"],
        ["city centre", "f"],
      ],
    },
    lp4: ["c", "a", "b", "a", "c"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - smaller pirate's coat" },
      { kind: "color", color: "purple", note: "purple - girl's swimsuit" },
      { kind: "text", texts: ["WAVES"], note: "WAVES - after 'big' on the sign" },
      { kind: "color", color: "green", note: "green - snail in the net" },
      { kind: "color", color: "pink", note: "pink - big box next to the girl" },
    ],
    rwp1: [
      ["a shoulder", "shoulder"],
      ["a pirate", "pirate"],
      ["a doctor", "doctor"],
      ["a tooth", "tooth"],
      ["a kangaroo", "kangaroo"],
    ],
    rwp2: ["b", "c", "b", "c", "a", "a"],
    rwp3: {
      blanks: [["shop"], ["thirsty"], ["glass"], ["present"], ["laughed"]],
      q6Options: [
        "An exciting place",
        "Mum's new clothes",
        "Vicky's shopping trip",
      ],
      q6Answer: "c",
    },
    rwp4: [
      { opts: ["This", "Every", "These"], ans: "c" },
      { opts: ["but", "because", "then"], ans: "a" },
      { opts: ["there", "it", "some"], ans: "b" },
      { opts: ["for", "to", "with"], ans: "b" },
      { opts: ["live", "living", "lives"], ans: "c" },
    ],
    rwp5: [
      ["the supermarket", "a supermarket", "supermarket"],
      ["one o'clock", "1 o'clock"],
      ["badminton"],
      ["pies", "four pies", "fruit pies", "four fruit pies"],
      ["salad", "the salad", "salad leaves", "the salad leaves"],
      ["Mum"],
      ["brilliant"],
    ],
    rwp6: {
      q1: ["table tennis"],
      q2: ["pool", "swimming pool", "water"],
      q3: ["under a chair", "under the chair"],
      q4: ["listening to music", "sitting on a blanket", "laughing"],
      s5: "A woman is eating ice cream.",
      s6: "A boy is wearing shorts.",
    },
  },
  {
    id: "mv2-03",
    title: "Movers 2 - Test 3",
    audioPath: "movers/mv2-03/Movers-2-3.m4a",
    lp1: [
      ["Daisy", "woman watching, holding lemonade"],
      ["Peter", "boy sitting on the floor, laughing"],
      ["Paul", "man helping a girl with her skates, near the cake"],
      ["Lily", "girl holding the clown's hand and a balloon"],
      ["Sam", "DJ playing music"],
    ],
    lp2: [
      ["23", "twenty-three"],
      ["balcony", "the balcony"],
      ["small"],
      ["Monday"],
      ["Hill"],
    ],
    lp3: {
      exampleUsed: ["f"],
      exampleSummary: "Example: rulers → F",
      items: [
        ["a guitar", "b"],
        ["a photo", "h"],
        ["a rubber", "g"],
        ["homework", "d"],
        ["a jacket", "e"],
      ],
    },
    lp4: ["b", "a", "c", "b", "a"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - rock on the sand near the tree" },
      { kind: "color", color: "green", note: "green - hat of the pirate that is sleeping" },
      { kind: "color", color: "pink", note: "pink - cloud above the rainbow" },
      { kind: "text", texts: ["FOOD"], note: "FOOD - on the box with the parrot sitting on it" },
      { kind: "color", color: "red", note: "red - ball that the kangaroo is holding" },
    ],
    rwp1: [
      ["a lake", "lake"],
      ["a plate", "plate"],
      ["a library", "library"],
      ["a cup", "cup"],
      ["a star", "star"],
    ],
    rwp2: ["c", "a", "c", "b", "a", "c"],
    rwp3: {
      blanks: [["cold"], ["afraid"], ["field"], ["vegetables"], ["hungry"]],
      q6Options: [
        "A naughty animal",
        "Lily's new pet",
        "A ride on a horse",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["largest", "larger", "large"], ans: "a" },
      { opts: ["because", "than", "or"], ans: "a" },
      { opts: ["who", "which", "what"], ans: "b" },
      { opts: ["Another", "Every", "Many"], ans: "c" },
      { opts: ["flew", "flying", "fly"], ans: "c" },
    ],
    rwp5: [
      ["present", "very big present", "big present"],
      ["bike"],
      ["pancakes", "chocolate pancakes", "his favourite pancakes", "his favourite chocolate pancakes"],
      ["go shopping"],
      ["friend", "best friend"],
      ["surprised", "very surprised"],
      ["fantastic"],
    ],
    rwp6: {
      q1: ["laughing", "skipping", "jumping"],
      q2: ["clouds"],
      q3: ["a bird", "a brown bird", "a chicken", "a brown chicken", "bird", "chicken"],
      q4: ["a bag", "a grey bag", "a green bag", "a handbag", "a grey handbag", "a green handbag"],
      s5: "There is a rainbow.",
      s6: "There are two children on the bus.",
    },
  },

  // =========================================================================
  // MOVERS 3
  // =========================================================================
  {
    id: "mv3-01",
    title: "Movers 3 - Test 1",
    audioPath: "movers/mv3-01/Movers-3-1.m4a",
    lp1: [
      ["Jane", "woman eating a salad and wearing a baseball cap"],
      ["Vicky", "girl with long black hair, eating"],
      ["Fred", "man wearing a waiter's uniform, carrying a bottle of water"],
      ["Sally", "woman eating soup, sitting with a young boy eating a burger"],
      ["Charlie", "boy eating chicken and chips, sitting with his dad"],
    ],
    lp2: [
      ["14", "fourteen"],
      ["coconut"],
      ["lemonade"],
      ["pasta"],
      ["Batly"],
    ],
    lp3: {
      exampleUsed: ["b"],
      exampleSummary: "Example: mum → B",
      items: [
        ["grandpa", "f"],
        ["aunt", "g"],
        ["uncle", "e"],
        ["dad", "a"],
        ["sister", "h"],
      ],
    },
    lp4: ["a", "b", "c", "a", "b"],
    lp5: [
      { kind: "color", color: "purple", note: "purple - dog that's jumping" },
      { kind: "color", color: "brown", note: "brown - big rabbit" },
      { kind: "color", color: "blue", note: "blue - football the girl is kicking" },
      { kind: "text", texts: ["JULIA"], note: "JULIA - on the side of the boat" },
      { kind: "color", color: "yellow", note: "yellow - towel on the boy's shoulder" },
    ],
    rwp1: [
      ["a snail", "snail"],
      ["a lift", "lift"],
      ["the moon", "moon"],
      ["a field", "field"],
      ["a shower", "shower"],
    ],
    rwp2: ["c", "b", "a", "c", "a", "b"],
    rwp3: {
      blanks: [["downstairs"], ["catch"], ["quickly"], ["net"], ["waves"]],
      q6Options: [
        "Grandma's two favourite sports!",
        "I want to be a doctor, too!",
        "A new pair of football boots!",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["more", "worse", "many"], ans: "a" },
      { opts: ["Why", "When", "What"], ans: "b" },
      { opts: ["long", "longer", "longest"], ans: "b" },
      { opts: ["no", "not", "nothing"], ans: "a" },
      { opts: ["their", "them", "theirs"], ans: "a" },
    ],
    rwp5: [
      ["swimsuit", "new swimsuit"],
      ["cafe", "café", "nice cafe", "nice café"],
      ["sauce", "tomato sauce", "tomatoes"],
      ["library"],
      ["bags", "lots of bags", "many bags"],
      ["couldn't find", "lost"],
      ["parrot", "blue parrot", "clever parrot", "clever blue parrot"],
    ],
    rwp6: {
      q1: ["trees", "two trees", "coconut trees", "palm trees", "two coconut trees", "two palm trees"],
      q2: ["cloud", "clouds", "big cloud", "white cloud", "big white cloud", "big white clouds"],
      q3: ["red"],
      q4: ["a bird", "the bird", "a rock", "the rock", "a seagull", "the seagull", "a pirate", "the pirate", "a blond pirate", "the blond pirate"],
      s5: "There are two shells on the beach.",
      s6: "A bird is flying above the waterfall.",
    },
  },
  {
    id: "mv3-02",
    title: "Movers 3 - Test 2",
    audioPath: "movers/mv3-02/Movers-3-2.m4a",
    lp1: [
      ["Jim", "boy cleaning the floor, wearing a moustache"],
      ["Daisy", "girl with black boots, carrying a box"],
      ["Fred", "boy wearing a hat, looking at the map"],
      ["Sally", "girl climbing the net"],
      ["Vicky", "girl with a parrot on her shoulder, putting a message in a bottle"],
    ],
    lp2: [
      ["Glass"],
      ["27", "twenty-seven"],
      ["dolphin", "dolphins", "a dolphin"],
      ["Ocean"],
      ["Monday"],
    ],
    lp3: {
      exampleUsed: ["f"],
      exampleSummary: "Example: a cup of coffee → F",
      items: [
        ["a milkshake", "c"],
        ["cheese", "b"],
        ["a plate of noodles", "d"],
        ["vegetables", "h"],
        ["a pancake", "a"],
      ],
    },
    lp4: ["c", "a", "b", "b", "a"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - horse in the field" },
      { kind: "color", color: "pink", note: "pink - biggest cloud" },
      { kind: "color", color: "red", note: "red - sweater on the house roof" },
      { kind: "text", texts: ["SUNNY"], note: "SUNNY - on the board before 'Farm'" },
      { kind: "color", color: "yellow", note: "yellow - tractor in the field" },
    ],
    rwp1: [
      ["a dentist", "dentist"],
      ["a funfair", "funfair"],
      ["a sports centre", "sports centre"],
      ["a film star", "film star"],
      ["a milkshake", "milkshake"],
    ],
    rwp2: ["c", "b", "b", "a", "c", "c"],
    rwp3: {
      blanks: [["throwing"], ["boring"], ["scored"], ["jungle"], ["teach"]],
      q6Options: [
        "A funny football game",
        "Fred helps the monkeys",
        "A picnic on the beach",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["sometimes", "often", "never"], ans: "b" },
      { opts: ["which", "where", "what"], ans: "b" },
      { opts: ["move", "moved", "moving"], ans: "a" },
      { opts: ["does", "is", "has"], ans: "b" },
      { opts: ["These", "Another", "This"], ans: "a" },
    ],
    rwp5: [
      ["breakfast", "her breakfast"],
      ["asleep", "sleeping", "all asleep", "all sleeping"],
      ["penguins", "the penguins", "penguins swimming", "the penguins swimming", "penguins playing", "the penguins playing", "penguins swim", "penguins play"],
      ["feed", "give food to", "give sandwiches to"],
      ["lions"],
      ["play with"],
      ["the website", "the school website"],
    ],
    rwp6: {
      q1: ["the plane", "a plane", "plane"],
      q2: ["drinking", "drinking water"],
      q3: ["a coat", "a yellow coat", "boots", "red boots"],
      q4: ["a blanket", "a red blanket", "a rug", "a red rug", "a mat", "a red mat"],
      s5: "The horse is jumping.",
      s6: "The boy is riding his bike.",
    },
  },
  {
    id: "mv3-03",
    title: "Movers 3 - Test 3",
    audioPath: "movers/mv3-03/Movers-3-3.m4a",
    lp1: [
      ["Jim", "boy wearing a pirate hat"],
      ["Charlie", "boy reading a comic book"],
      ["Clare", "girl playing with rabbits"],
      ["Fred", "boy making sandwiches"],
      ["Jane", "girl with a toy dolphin"],
    ],
    lp2: [
      ["tractor"],
      ["horses"],
      ["Foggy"],
      ["field"],
      ["lake"],
    ],
    lp3: {
      exampleUsed: ["b"],
      exampleSummary: "Example: cheese → B",
      items: [
        ["soup", "g"],
        ["pasta", "f"],
        ["sauce", "e"],
        ["coffee", "c"],
        ["vegetables", "a"],
      ],
    },
    lp4: ["c", "b", "a", "a", "c"],
    lp5: [
      { kind: "color", color: "grey", note: "grey - man's scarf" },
      { kind: "text", texts: ["CIRCLE"], note: "CIRCLE - next to 'Cinema'" },
      { kind: "color", color: "red", note: "red - coat of the girl with a phone" },
      { kind: "color", color: "blue", note: "blue - driver's cap" },
      { kind: "color", color: "yellow", note: "yellow - ice skates on the poster" },
    ],
    rwp1: [
      ["a bowl", "bowl"],
      ["a cinema", "cinema"],
      ["cheese"],
      ["a farm", "farm"],
      ["a supermarket", "supermarket"],
    ],
    rwp2: ["b", "a", "c", "b", "c", "a"],
    rwp3: {
      blanks: [["climb"], ["ground"], ["fell"], ["strong"], ["carried"]],
      q6Options: [
        "Charlie loses his sister",
        "An exciting day in the forest",
        "Daisy and Charlie help Dad",
      ],
      q6Answer: "b",
    },
    rwp4: [
      { opts: ["when", "which", "what"], ans: "b" },
      { opts: ["than", "because", "but"], ans: "b" },
      { opts: ["any", "both", "most"], ans: "c" },
      { opts: ["with", "of", "like"], ans: "c" },
      { opts: ["these", "every", "that"], ans: "a" },
    ],
    rwp5: [
      ["train"],
      ["boring"],
      ["doll", "Lucy", "doll Lucy"],
      ["phoned", "called"],
      ["wait for"],
      ["all afternoon"],
      ["stopped the train"],
    ],
    rwp6: {
      q1: ["shorts and T-shirts", "red shorts and white T-shirts", "red shorts and T-shirts", "shorts and white T-shirts"],
      q2: ["sleeping", "asleep", "black", "black and white"],
      q3: ["in the water", "in the sea", "swimming", "He is swimming"],
      q4: ["fishing", "He's fishing", "in a boat", "He's in a boat"],
      s5: "A family is having a picnic.",
      s6: "One boy is coming out of the sea.",
    },
  },

  // =========================================================================
  // MOVERS 4
  // =========================================================================
  {
    id: "mv4-01",
    title: "Movers 4 - Test 1",
    audioPath: "movers/mv4-01/Movers-4-1.m4a",
    lp1: [
      ["Julia", "girl standing by her bike, with a bag on her back"],
      ["Fred", "boy skipping, with curly hair"],
      ["Sally", "girl with glasses, on the ground near the water"],
      ["Peter", "boy in shorts, with a skateboard"],
      ["Daisy", "girl sitting on the grass, having a picnic"],
    ],
    lp2: [
      ["Jaker"],
      ["Tuesday", "Tuesdays"],
      ["clown", "a clown"],
      ["6", "six"],
      ["white"],
    ],
    lp3: {
      exampleUsed: ["e"],
      exampleSummary: "Example: scarf → E",
      items: [
        ["comic", "a"],
        ["toothbrushes", "c"],
        ["cup", "g"],
        ["ticket", "h"],
        ["plant", "f"],
      ],
    },
    lp4: ["b", "c", "a", "b", "c"],
    lp5: [
      { kind: "color", color: "pink", note: "pink - map that the boy's holding" },
      { kind: "color", color: "green", note: "green - girl's helmet" },
      { kind: "text", texts: ["SUNNY"], note: "SUNNY - on the plane's message" },
      { kind: "color", color: "orange", note: "orange - snail with the bigger shell" },
      { kind: "color", color: "purple", note: "purple - leaf on the tree" },
    ],
    rwp1: [
      ["a shower", "shower"],
      ["a dolphin", "dolphin"],
      ["a basement", "basement"],
      ["a bat", "bat"],
      ["a balcony", "balcony"],
    ],
    rwp2: ["c", "c", "a", "b", "b", "a"],
    rwp3: {
      blanks: [["cold"], ["glasses"], ["opened"], ["sweater"], ["laughed"]],
      q6Options: [
        "Sally's new friend",
        "Sally goes ice skating",
        "Sally's presents",
      ],
      q6Answer: "c",
    },
    rwp4: [
      { opts: ["where", "which", "who"], ans: "a" },
      { opts: ["first", "well", "better"], ans: "b" },
      { opts: ["no", "never", "nothing"], ans: "b" },
      { opts: ["to", "in", "at"], ans: "c" },
      { opts: ["than", "or", "because"], ans: "c" },
    ],
    rwp5: [
      ["to the park"],
      ["pet shop"],
      ["garden"],
      ["kitten"],
      ["Vicky"],
      ["surprised"],
      ["cage", "new cage"],
    ],
    rwp6: {
      q1: ["coat", "white coat"],
      q2: ["balloons", "some balloons", "six balloons"],
      q3: ["two", "2"],
      q4: ["flowers", "some flowers", "a plant"],
      s5: "The boy's friends have a cake and some balloons.",
      s6: "The boy's toothbrush is in a glass.",
    },
  },
  {
    id: "mv4-02",
    title: "Movers 4 - Test 2",
    audioPath: "movers/mv4-02/Movers-4-2.m4a",
    lp1: [
      ["Fred", "boy dressed as a clown"],
      ["Vicky", "girl planting flowers, next to a girl carrying a bag"],
      ["Jane", "girl feeding carrots to the rabbit"],
      ["Charlie", "boy with black curly hair, taking off his coat"],
      ["Sally", "girl wearing a nurse's uniform, talking to a girl wearing a moustache"],
    ],
    lp2: [
      ["bus"],
      ["lions"],
      ["Parrot"],
      ["water"],
      ["Elks"],
    ],
    lp3: {
      exampleUsed: ["b"],
      exampleSummary: "Example: Sue → B",
      items: [
        ["Hugo", "a"],
        ["Zoe", "e"],
        ["Bill", "h"],
        ["Matt", "d"],
        ["Grace", "g"],
      ],
    },
    lp4: ["c", "b", "a", "c", "a"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - jacket of the man on the bike" },
      { kind: "color", color: "yellow", note: "yellow - smaller dolphin" },
      { kind: "color", color: "purple", note: "purple - bat the girl is holding" },
      { kind: "text", texts: ["RIVER"], note: "RIVER - on the side of the boat, next to 'STAR'" },
      { kind: "color", color: "red", note: "red - man's sweater" },
    ],
    rwp1: [
      ["a net", "net"],
      ["a scarf", "scarf"],
      ["a café", "a cafe", "café", "cafe"],
      ["a shower", "shower"],
      ["roller skates"],
    ],
    rwp2: ["a", "c", "b", "a", "c", "b"],
    rwp3: {
      blanks: [["clapped"], ["cheese"], ["cup"], ["carried"], ["present"]],
      q6Options: [
        "A happy morning for Mum!",
        "Jack eats a lot of food!",
        "Sally's mother has a good idea!",
      ],
      q6Answer: "a",
    },
    rwp4: [
      { opts: ["live", "lived", "living"], ans: "a" },
      { opts: ["Any", "Both", "Nothing"], ans: "c" },
      { opts: ["has", "have", "having"], ans: "a" },
      { opts: ["tallest", "taller", "tall"], ans: "c" },
      { opts: ["where", "who", "which"], ans: "b" },
    ],
    rwp5: [
      ["driver", "train driver"],
      ["drive", "try and drive", "try to drive", "drive her car", "drive the car", "try to drive her car", "try to drive the car"],
      ["snow", "lots of snow"],
      ["car park", "place for cars"],
      ["home", "back home", "home again", "back home again"],
      ["Mary and Fred", "Mrs Sail's children", "The children"],
      ["Lake Park", "the park", "the lake"],
    ],
    rwp6: {
      q1: ["a bicycle", "the bicycle", "a bike", "the bike", "a blue bike", "a blue bicycle", "a blue and yellow bike", "a cycle"],
      q2: ["a football", "the football", "a soccer ball", "the soccer ball", "a black and white ball"],
      q3: ["flying", "looking at the bee"],
      q4: ["the dog", "a dog", "the brown dog", "a brown dog"],
      s5: "There is some food on the blanket.",
      s6: "The rabbits are eating grass.",
    },
  },
  {
    id: "mv4-03",
    title: "Movers 4 - Test 3",
    audioPath: "movers/mv4-03/Movers-4-3.m4a",
    lp1: [
      ["Zoe", "woman watering plants near the window"],
      ["Jane", "girl rollerskating, who has fallen on the ground"],
      ["Jack", "boy fixing a bike, wearing a baseball cap"],
      ["Charlie", "boy with brown hair, drying his hands"],
      ["Lily", "girl under a tree, holding a box"],
    ],
    lp2: [
      ["Evans"],
      ["Thursday", "every Thursday"],
      ["19", "19th", "nineteen", "nineteenth"],
      ["milkshake", "milkshakes"],
      ["Coffee"],
    ],
    lp3: {
      exampleUsed: ["d"],
      exampleSummary: "Example: his uncle → D",
      items: [
        ["his aunt", "c"],
        ["his brother", "h"],
        ["his sister", "e"],
        ["his cousin", "a"],
        ["his daughter", "f"],
      ],
    },
    lp4: ["b", "a", "c", "c", "b"],
    lp5: [
      { kind: "color", color: "blue", note: "blue - man's beard" },
      { kind: "color", color: "green", note: "green - lamp on the desk" },
      { kind: "color", color: "yellow", note: "yellow - longer ruler" },
      { kind: "text", texts: ["LAKES"], note: "LAKES - on the book" },
      { kind: "color", color: "pink", note: "pink - moon on the poster on the wall" },
    ],
    rwp1: [
      ["teeth"],
      ["a supermarket", "supermarket"],
      ["a station", "station"],
      ["shoulders"],
      ["beards"],
    ],
    rwp2: ["a", "c", "a", "c", "b", "a"],
    rwp3: {
      blanks: [["present"], ["cook"], ["chocolate"], ["bottle"], ["laughed"]],
      q6Options: [
        "Dad's birthday",
        "Mr Brown buys a cake",
        "Mum's birthday present",
      ],
      q6Answer: "c",
    },
    rwp4: [
      { opts: ["up", "for", "than"], ans: "c" },
      { opts: ["that", "what", "where"], ans: "a" },
      { opts: ["down", "sometimes", "outside"], ans: "b" },
      { opts: ["at", "off", "by"], ans: "a" },
      { opts: ["does", "did", "do"], ans: "c" },
    ],
    rwp5: [
      ["make lunch", "make the lunch", "make food", "make the food", "get lunch", "get the lunch", "get food", "get the food"],
      ["Peter", "the brother"],
      ["the tractor", "a tractor", "the old tractor", "an old tractor"],
      ["cat", "mother cat", "big cat"],
      ["kittens", "babies", "baby cats", "small cats"],
      ["grandpa", "their grandpa", "grandfather", "their grandfather"],
      ["food"],
    ],
    rwp6: {
      q1: ["dolphin", "small dolphin", "little dolphin", "grey dolphin"],
      q2: ["mirror", "long mirror"],
      q3: ["reading", "he's reading", "reading a comic", "he's reading a comic", "looking at a comic", "he's looking at a comic"],
      q4: ["a jacket", "a black jacket", "he's wearing a black jacket", "a T-shirt", "a blue T-shirt", "trousers", "grey trousers"],
      s5: "A boy is listening to music.",
      s6: "A girl is writing on her laptop.",
    },
  },
];

function loadPartImageMap(examId) {
  const manifestPath = path.join(MANIFEST_DIR, `${examId}.manifest.json`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const byPart = new Map();
  for (const asset of manifest.assets) {
    if (asset.partId) {
      byPart.set(asset.partId, {
        imagePath: asset.objectKey,
        imageSize: { width: asset.width, height: asset.height },
      });
    }
  }
  return byPart;
}

function buildExam(spec) {
  const imgMap = loadPartImageMap(spec.id);
  const img = (partId) => imgMap.get(partId);

  const pinXs = [18, 34, 50, 66, 82];
  const zoneXs = [10, 27, 44, 61, 78];

  const lp1Img = img("l-p1");
  const lp2Img = img("l-p2");
  const lp3Img = img("l-p3");
  const lp4Img = img("l-p4");
  const lp5Img = img("l-p5");
  const rwp1Img = img("rw-p1");
  const rwp2Img = img("rw-p2");
  const rwp3Img = img("rw-p3");
  const rwp4Img = img("rw-p4");
  const rwp5Img = img("rw-p5");
  const rwp6Img = img("rw-p6");

  const lp1Answers = {};
  spec.lp1.forEach((_, idx) => {
    lp1Answers[`n${idx + 1}`] = `t${idx + 1}`;
  });

  return {
    id: spec.id,
    level: "movers",
    status: "published",
    title: spec.title,
    durationMin: 60,
    audioPath: spec.audioPath,
    schemaVersion: 2,
    templateId: "movers-2018",
    parts: [
      {
        id: "l-p1",
        title: "Listening - Part 1",
        instruction: "Listen and draw lines.",
        layout: "interactive_canvas",
        imagePath: lp1Img.imagePath,
        imageSize: lp1Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "l-p1-q1",
            number: 1,
            type: "image_pin_matching",
            prompt: "Match the 5 names to the people.",
            imagePath: lp1Img.imagePath,
            labels: spec.lp1.map(([name], idx) => ({
              id: `n${idx + 1}`,
              text: name,
            })),
            targets: spec.lp1.map(([name, desc], idx) => ({
              id: `t${idx + 1}`,
              x: pinXs[idx],
              y: 50,
              note: `${name} - ${desc}`,
            })),
            answers: lp1Answers,
          },
        ],
      },
      {
        id: "l-p2",
        title: "Listening - Part 2",
        instruction: "Listen and write.",
        layout: "split_media_left",
        imagePath: lp2Img.imagePath,
        imageSize: lp2Img.imageSize,
        zoomable: true,
        questions: spec.lp2.map((acceptedAnswers, idx) => ({
          id: `l-p2-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "l-p3",
        title: "Listening - Part 3",
        instruction: "Listen and write a letter in each box.",
        layout: "split_media_left",
        imagePath: lp3Img.imagePath,
        imageSize: lp3Img.imageSize,
        zoomable: true,
        exampleUsed: spec.lp3.exampleUsed,
        exampleSummary: spec.lp3.exampleSummary,
        questions: spec.lp3.items.map(([label, answer], idx) => ({
          id: `l-p3-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: label,
          options: AH_OPTIONS,
          answer,
        })),
      },
      {
        id: "l-p4",
        title: "Listening - Part 4",
        instruction: "Listen and tick (✓) the box.",
        layout: "split_media_left",
        optionStyle: "abc_horizontal",
        imagePath: lp4Img.imagePath,
        imageSize: lp4Img.imageSize,
        zoomable: true,
        questions: spec.lp4.map((answer, idx) => ({
          id: `l-p4-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: ABC_OPTIONS,
          answer,
        })),
      },
      {
        id: "l-p5",
        title: "Listening - Part 5",
        instruction: "Listen and colour and write.",
        layout: "interactive_canvas",
        imagePath: lp5Img.imagePath,
        imageSize: lp5Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "l-p5-q1",
            number: 1,
            type: "image_color_drop",
            prompt: "Colour and write.",
            imagePath: lp5Img.imagePath,
            palette: PALETTE,
            zones: spec.lp5.map((z, idx) =>
              z.kind === "text"
                ? {
                    id: `z${idx + 1}`,
                    x: zoneXs[idx],
                    y: 45,
                    w: 12,
                    h: 12,
                    kind: "text",
                    acceptedTexts: z.texts,
                    note: z.note,
                  }
                : {
                    id: `z${idx + 1}`,
                    x: zoneXs[idx],
                    y: 45,
                    w: 12,
                    h: 12,
                    kind: "color",
                    acceptedColors: [z.color],
                    note: z.note,
                  },
            ),
          },
        ],
      },
      {
        id: "rw-p1",
        title: "Reading & Writing - Part 1",
        instruction: "Choose the correct words and write them on the lines.",
        layout: "split_media_left",
        imagePath: rwp1Img.imagePath,
        imageSize: rwp1Img.imageSize,
        zoomable: true,
        questions: spec.rwp1.map((acceptedAnswers, idx) => ({
          id: `rw-p1-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "rw-p2",
        title: "Reading & Writing - Part 2",
        instruction: "Read the text and choose the best answer.",
        layout: "split_media_left",
        optionStyle: "abc_horizontal",
        imagePath: rwp2Img.imagePath,
        imageSize: rwp2Img.imageSize,
        zoomable: true,
        questions: spec.rwp2.map((answer, idx) => ({
          id: `rw-p2-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: ABC_OPTIONS,
          answer,
        })),
      },
      {
        id: "rw-p3",
        title: "Reading & Writing - Part 3",
        instruction: "Read the story. Choose a word from the box.",
        layout: "split_media_left",
        imagePath: rwp3Img.imagePath,
        imageSize: rwp3Img.imageSize,
        zoomable: true,
        questions: [
          ...spec.rwp3.blanks.map((acceptedAnswers, idx) => ({
            id: `rw-p3-q${idx + 1}`,
            number: idx + 1,
            type: "fill_blank",
            prompt: `Question ${idx + 1}`,
            acceptedAnswers,
          })),
          {
            id: "rw-p3-q6",
            number: 6,
            type: "mcq",
            prompt: "Now choose the best name for the story.",
            options: spec.rwp3.q6Options.map((text, idx) => ({
              id: ["a", "b", "c"][idx],
              text,
            })),
            answer: spec.rwp3.q6Answer,
          },
        ],
      },
      {
        id: "rw-p4",
        title: "Reading & Writing - Part 4",
        instruction: "Read the text. Choose the right words.",
        layout: "split_media_left",
        optionStyle: "abc_horizontal",
        imagePath: rwp4Img.imagePath,
        imageSize: rwp4Img.imageSize,
        zoomable: true,
        questions: spec.rwp4.map((item, idx) => ({
          id: `rw-p4-q${idx + 1}`,
          number: idx + 1,
          type: "mcq",
          prompt: `Question ${idx + 1}`,
          options: item.opts.map((text, oIdx) => ({
            id: ["a", "b", "c"][oIdx],
            text,
          })),
          answer: item.ans,
        })),
      },
      {
        id: "rw-p5",
        title: "Reading & Writing - Part 5",
        instruction: "Look at the pictures and read the story. Write words to complete the sentences.",
        layout: "split_media_left",
        imagePath: rwp5Img.imagePath,
        imageSize: rwp5Img.imageSize,
        zoomable: true,
        questions: spec.rwp5.map((acceptedAnswers, idx) => ({
          id: `rw-p5-q${idx + 1}`,
          number: idx + 1,
          type: "fill_blank",
          prompt: `Question ${idx + 1}`,
          acceptedAnswers,
        })),
      },
      {
        id: "rw-p6",
        title: "Reading & Writing - Part 6",
        instruction: "Look and read and write.",
        layout: "split_media_left",
        imagePath: rwp6Img.imagePath,
        imageSize: rwp6Img.imageSize,
        zoomable: true,
        questions: [
          {
            id: "rw-p6-q1",
            number: 1,
            type: "fill_blank",
            prompt: "Question 1",
            acceptedAnswers: spec.rwp6.q1,
          },
          {
            id: "rw-p6-q2",
            number: 2,
            type: "fill_blank",
            prompt: "Question 2",
            acceptedAnswers: spec.rwp6.q2,
          },
          {
            id: "rw-p6-q3",
            number: 3,
            type: "fill_blank",
            prompt: "Question 3",
            acceptedAnswers: spec.rwp6.q3,
          },
          {
            id: "rw-p6-q4",
            number: 4,
            type: "fill_blank",
            prompt: "Question 4",
            acceptedAnswers: spec.rwp6.q4,
          },
          {
            id: "rw-p6-q5",
            number: 5,
            type: "fill_blank",
            prompt: "Write sentence 1 about the picture.",
            acceptedAnswers: [],
            points: 1,
            ui: {
              manualGrading: true,
              sampleAnswer: spec.rwp6.s5,
            },
          },
          {
            id: "rw-p6-q6",
            number: 6,
            type: "fill_blank",
            prompt: "Write sentence 2 about the picture.",
            acceptedAnswers: [],
            points: 1,
            ui: {
              manualGrading: true,
              sampleAnswer: spec.rwp6.s6,
            },
          },
        ],
      },
    ],
  };
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const spec of EXAMS) {
    const exam = buildExam(spec);
    const outPath = path.join(OUT_DIR, `${spec.id}.json`);
    fs.writeFileSync(outPath, JSON.stringify(exam, null, 2) + "\n", "utf8");
    console.log(`[compile] ${spec.id}: wrote ${path.relative(ROOT, outPath)} (${exam.parts.length} parts)`);
  }
}

main();
